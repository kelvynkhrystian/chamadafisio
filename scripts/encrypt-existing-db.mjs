/**
 * scripts/encrypt-existing-db.mjs
 *
 * Script idempotente para criptografar em repouso (AES-256-GCM) todos os registros
 * legados/existentes no banco MySQL em todas as tabelas exceto `SupportMonitoringConfig`.
 *
 * Uso: node scripts/encrypt-existing-db.mjs
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

// Carrega .env caso não tenha sido injetado no ambiente
function loadDotEnv() {
  const envPath = path.join(rootDir, ".env");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadDotEnv();

const RANDOM_ENC_PREFIX = "enc:v1:";
const DET_ENC_PREFIX = "enc:d1:";
const ENCRYPTED_JSON_KEY = "__psi_enc__";
const DEV_FALLBACK_KEY_MATERIAL = "psi-local-dev-encryption-fallback-only";

function getMasterKeyMaterial() {
  return (
    process.env.PSI_ENCRYPTION_KEY?.trim() ||
    process.env.JWT_SECRET?.trim() ||
    DEV_FALLBACK_KEY_MATERIAL
  );
}

function getRandomKey() {
  return crypto.createHash("sha256").update(getMasterKeyMaterial()).digest();
}

function getDeterministicKeys() {
  const material = getMasterKeyMaterial();
  return {
    encKey: crypto.createHash("sha256").update(`${material}:psi-db-det-key-v1`).digest(),
    ivKey: crypto.createHash("sha256").update(`${material}:psi-db-det-iv-v1`).digest(),
  };
}

function isEncrypted(val) {
  return (
    typeof val === "string" &&
    (val.startsWith(RANDOM_ENC_PREFIX) || val.startsWith(DET_ENC_PREFIX))
  );
}

function isEncryptedJson(val) {
  if (!val || typeof val !== "object" || Array.isArray(val)) return false;
  const keys = Object.keys(val);
  return keys.length === 1 && keys[0] === ENCRYPTED_JSON_KEY && isEncrypted(val[ENCRYPTED_JSON_KEY]);
}

function encryptRandom(plain) {
  if (isEncrypted(plain)) return plain;
  const key = getRandomKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${RANDOM_ENC_PREFIX}${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

function encryptDeterministic(plain, model, field, normalizeLowercase = false) {
  if (isEncrypted(plain)) return plain;
  const canonical = normalizeLowercase ? plain.trim().toLowerCase() : plain;
  const { encKey, ivKey } = getDeterministicKeys();
  const iv = crypto
    .createHmac("sha256", ivKey)
    .update(`${model}.${field}:${canonical}`, "utf8")
    .digest()
    .subarray(0, 12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encKey, iv);
  const encrypted = Buffer.concat([cipher.update(canonical, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${DET_ENC_PREFIX}${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

/**
 * Extrai exatamente o mapa MODEL_ENCRYPTION_MAP definido em src/lib/db-encryption.ts
 * para manter fonte única de verdade (zero divergência entre runtime e migração).
 */
function loadModelEncryptionMap() {
  const srcPath = path.join(rootDir, "src", "lib", "db-encryption.ts");
  const src = fs.readFileSync(srcPath, "utf8");
  const match = src.match(
    /export const MODEL_ENCRYPTION_MAP:\s*Record<string,\s*ModelEncryptionConfig>\s*=\s*(\{[\s\S]*?\n\});/
  );
  if (!match) {
    throw new Error("Não foi possível extrair MODEL_ENCRYPTION_MAP de src/lib/db-encryption.ts");
  }
  return new Function(`return (${match[1]});`)();
}

function modelToDelegateName(modelName) {
  return modelName.charAt(0).toLowerCase() + modelName.slice(1);
}

async function main() {
  const prisma = new PrismaClient();
  const map = loadModelEncryptionMap();
  const models = Object.keys(map);

  console.log(`\n🔐 PSI — Criptografia em Repouso (AES-256-GCM) de todo o banco de dados`);
  console.log(`   Modelos cobertos: ${models.length} (Exceção explícita: SupportMonitoringConfig)\n`);

  let totalRowsScanned = 0;
  let totalRowsUpdated = 0;
  let totalFieldsEncrypted = 0;

  try {
    for (const model of models) {
      const fields = map[model];
      const fieldEntries = Object.entries(fields);
      if (fieldEntries.length === 0) continue;

      const delegateName = modelToDelegateName(model);
      const delegate = prisma[delegateName];
      if (!delegate) {
        console.warn(`⚠️ Delegate não encontrado no PrismaClient: ${delegateName}`);
        continue;
      }

      const rows = await delegate.findMany();
      totalRowsScanned += rows.length;
      let modelUpdated = 0;

      for (const row of rows) {
        const updateData = {};

        for (const [field, mode] of fieldEntries) {
          const current = row[field];
          if (current === null || current === undefined) continue;

          if (mode === "json") {
            if (!isEncryptedJson(current)) {
              updateData[field] = {
                [ENCRYPTED_JSON_KEY]: encryptRandom(JSON.stringify(current)),
              };
              totalFieldsEncrypted++;
            }
          } else if (typeof current === "string") {
            if (!isEncrypted(current)) {
              if (mode === "deterministic") {
                updateData[field] = encryptDeterministic(current, model, field, false);
              } else if (mode === "deterministic_lower") {
                updateData[field] = encryptDeterministic(current, model, field, true);
              } else {
                updateData[field] = encryptRandom(current);
              }
              totalFieldsEncrypted++;
            }
          }
        }

        if (Object.keys(updateData).length > 0) {
          await delegate.update({
            where: { id: row.id },
            data: updateData,
          });
          modelUpdated++;
          totalRowsUpdated++;
        }
      }

      if (rows.length > 0) {
        console.log(
          `   ✅ ${model.padEnd(30)} registros: ${String(rows.length).padStart(4)} | criptografados agora: ${modelUpdated}`
        );
      }
    }

    console.log(
      `\n🎉 Concluído! ${totalRowsScanned} registros inspecionados, ${totalRowsUpdated} atualizados, ${totalFieldsEncrypted} campos criptografados.`
    );
    console.log(
      `ℹ️ Tabela SupportMonitoringConfig preservada com contato em claro (somente apiPasswordHash protegido).\n`
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("❌ Erro ao criptografar banco existente:", err);
  process.exit(1);
});
