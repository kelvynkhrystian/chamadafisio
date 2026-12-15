import type { AdminAccount, Patient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  decryptDbString,
  encryptDbDeterministic,
  isEncryptedDbString,
} from "@/lib/db-encryption";

const DEV_FALLBACK_KEY_MATERIAL = "psi-local-dev-encryption-fallback-only";

function getActiveEncryptionKeyMaterial(): string {
  return (
    process.env.PSI_ENCRYPTION_KEY?.trim() ||
    process.env.JWT_SECRET?.trim() ||
    (process.env.NODE_ENV !== "production" ? DEV_FALLBACK_KEY_MATERIAL : "")
  );
}

/**
 * Retorna chaves alternativas configuradas no ambiente (ex: transição entre JWT_SECRET e PSI_ENCRYPTION_KEY)
 * usadas apenas como fallback de leitura para auto-migrar contas legadas sem quebrar o login.
 */
function getAlternateEncryptionKeys(): string[] {
  const active = getActiveEncryptionKeyMaterial();
  const candidates = [
    process.env.PSI_ENCRYPTION_KEY?.trim(),
    process.env.JWT_SECRET?.trim(),
    process.env.NODE_ENV !== "production" ? DEV_FALLBACK_KEY_MATERIAL : undefined,
  ].filter((v): v is string => Boolean(v && v.length > 0 && v !== active));

  return Array.from(new Set(candidates));
}

function decryptOptionalWithKey(value: string | null, keyMaterial: string): string | null {
  if (value === null || value === undefined) return null;
  if (!isEncryptedDbString(value)) return value;
  const decrypted = decryptDbString(value, keyMaterial);
  return isEncryptedDbString(decrypted) ? value : decrypted;
}

export interface ResilientAdminLookup {
  admin: AdminAccount;
  needsReencrypt: boolean;
}

export interface ResilientPatientLookup {
  patient: Patient;
  needsReencrypt: boolean;
}

/**
 * Busca conta administrativa por e-mail com suporte automático a:
 * 1) Registro criptografado pela chave ativa (caminho rápido indexado)
 * 2) Registro legado em texto puro no banco (antes de rodar `npm run db:encrypt`)
 * 3) Registro criptografado pela chave alternativa (ex: transição JWT_SECRET -> PSI_ENCRYPTION_KEY)
 */
export async function findAdminByEmailResilient(
  rawEmail: string
): Promise<ResilientAdminLookup | null> {
  const normalizedEmail = rawEmail.trim().toLowerCase();

  // 1. Caminho rápido padrão (criptografia determinística com chave ativa)
  const direct = await prisma.adminAccount.findUnique({
    where: { email: normalizedEmail },
  });

  if (direct) {
    if (!isEncryptedDbString(direct.passwordHash)) {
      return { admin: direct, needsReencrypt: false };
    }

    // Se o e-mail bateu mas o passwordHash veio ainda cifrado (chave mista), tenta chaves alternativas
    for (const altKey of getAlternateEncryptionKeys()) {
      const decryptedHash = decryptDbString(direct.passwordHash, altKey);
      if (!isEncryptedDbString(decryptedHash)) {
        return {
          admin: {
            ...direct,
            passwordHash: decryptedHash,
            name: decryptOptionalWithKey(direct.name, altKey) ?? direct.name,
            phone: decryptOptionalWithKey(direct.phone, altKey) ?? direct.phone,
            crpCrm: decryptOptionalWithKey(direct.crpCrm, altKey),
            twoFactorSecret: decryptOptionalWithKey(direct.twoFactorSecret, altKey),
            twoFactorRecoveryCodes: decryptOptionalWithKey(direct.twoFactorRecoveryCodes, altKey),
          },
          needsReencrypt: true,
        };
      }
    }

    return { admin: direct, needsReencrypt: false };
  }

  // 2. Fallback seguro: em instalação standalone há apenas 1-2 contas admin
  const allAdmins = await prisma.adminAccount.findMany();
  const altKeys = getAlternateEncryptionKeys();

  for (const row of allAdmins) {
    // 2a. Registro legado em texto puro (db-encryption.decryptDbString já retorna texto puro)
    if (!isEncryptedDbString(row.email) && row.email.trim().toLowerCase() === normalizedEmail) {
      let resolvedHash = row.passwordHash;
      if (isEncryptedDbString(resolvedHash)) {
        for (const altKey of altKeys) {
          const candidateHash = decryptDbString(resolvedHash, altKey);
          if (!isEncryptedDbString(candidateHash)) {
            resolvedHash = candidateHash;
            break;
          }
        }
      }
      return {
        admin: {
          ...row,
          email: normalizedEmail,
          passwordHash: resolvedHash,
        },
        needsReencrypt: true,
      };
    }

    // 2b. Registro cifrado com chave alternativa (ex: PSI_ENCRYPTION_KEY adicionada após criar conta com JWT_SECRET)
    if (isEncryptedDbString(row.email)) {
      for (const altKey of altKeys) {
        const decryptedEmail = decryptDbString(row.email, altKey);
        if (
          !isEncryptedDbString(decryptedEmail) &&
          decryptedEmail.trim().toLowerCase() === normalizedEmail
        ) {
          const decryptedHash = decryptDbString(row.passwordHash, altKey);
          return {
            admin: {
              ...row,
              email: normalizedEmail,
              passwordHash: isEncryptedDbString(decryptedHash) ? row.passwordHash : decryptedHash,
              name: decryptOptionalWithKey(row.name, altKey) ?? row.name,
              phone: decryptOptionalWithKey(row.phone, altKey) ?? row.phone,
              crpCrm: decryptOptionalWithKey(row.crpCrm, altKey),
              twoFactorSecret: decryptOptionalWithKey(row.twoFactorSecret, altKey),
              twoFactorRecoveryCodes: decryptOptionalWithKey(row.twoFactorRecoveryCodes, altKey),
            },
            needsReencrypt: true,
          };
        }
      }
    }
  }

  return null;
}

/**
 * Re-criptografa e consolida uma conta administrativa encontrada via fallback legado/alternativo
 * usando a chave ativa atual, garantindo que próximos logins usem o índice criptografado diretamente.
 */
export async function healAdminEncryption(admin: AdminAccount): Promise<void> {
  try {
    await prisma.adminAccount.update({
      where: { id: admin.id },
      data: {
        email: admin.email.trim().toLowerCase(),
        passwordHash: admin.passwordHash,
        name: admin.name,
        phone: admin.phone,
        crpCrm: admin.crpCrm,
        twoFactorSecret: admin.twoFactorSecret,
        twoFactorRecoveryCodes: admin.twoFactorRecoveryCodes,
      },
    });
  } catch (err) {
    console.warn("[AuthLookup] Aviso não-crítico ao re-criptografar conta admin legada:", err);
  }
}

/**
 * Busca conta de paciente por e-mail com fallback automático para registros legados em texto puro
 * ou cifrados com chave alternativa.
 */
export async function findPatientByEmailResilient(
  rawEmail: string
): Promise<ResilientPatientLookup | null> {
  const normalizedEmail = rawEmail.trim().toLowerCase();

  // 1. Caminho rápido padrão (indexado criptografado)
  const direct = await prisma.patient.findFirst({
    where: { email: normalizedEmail },
  });

  if (direct) {
    if (!direct.passwordHash || !isEncryptedDbString(direct.passwordHash)) {
      return { patient: direct, needsReencrypt: false };
    }
    for (const altKey of getAlternateEncryptionKeys()) {
      const decryptedHash = decryptDbString(direct.passwordHash, altKey);
      if (!isEncryptedDbString(decryptedHash)) {
        return {
          patient: { ...direct, passwordHash: decryptedHash },
          needsReencrypt: true,
        };
      }
    }
    return { patient: direct, needsReencrypt: false };
  }

  // 2. Fallback para registro legado em texto puro (consulta direta O(1) via índice)
  try {
    const plainRows = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM Patient WHERE LOWER(email) = ${normalizedEmail} LIMIT 1
    `;
    if (plainRows.length > 0) {
      const patient = await prisma.patient.findUnique({
        where: { id: plainRows[0].id },
      });
      if (patient) {
        return {
          patient: { ...patient, email: normalizedEmail },
          needsReencrypt: true,
        };
      }
    }
  } catch {
    // Segue para fallback de chave alternativa
  }

  // 3. Fallback para registro cifrado com chave alternativa
  for (const altKey of getAlternateEncryptionKeys()) {
    try {
      const altEncryptedEmail = encryptDbDeterministic(normalizedEmail, "Patient", "email", {
        normalizeLowercase: true,
        customKeyMaterial: altKey,
      });
      const altRows = await prisma.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM Patient WHERE email = ${altEncryptedEmail} LIMIT 1
      `;
      if (altRows.length > 0) {
        const patient = await prisma.patient.findUnique({
          where: { id: altRows[0].id },
        });
        if (patient) {
          const decryptedHash = patient.passwordHash
            ? decryptDbString(patient.passwordHash, altKey)
            : null;
          return {
            patient: {
              ...patient,
              email: normalizedEmail,
              passwordHash:
                decryptedHash && !isEncryptedDbString(decryptedHash)
                  ? decryptedHash
                  : patient.passwordHash,
              fullName: decryptOptionalWithKey(patient.fullName, altKey) ?? patient.fullName,
              phone: decryptOptionalWithKey(patient.phone, altKey) ?? patient.phone,
              cpf: decryptOptionalWithKey(patient.cpf, altKey),
              gender: decryptOptionalWithKey(patient.gender, altKey),
              address: decryptOptionalWithKey(patient.address, altKey),
              emergencyContact: decryptOptionalWithKey(patient.emergencyContact, altKey),
            },
            needsReencrypt: true,
          };
        }
      }
    } catch {
      // Continua tentando próxima chave
    }
  }

  return null;
}

export async function healPatientEncryption(patient: Patient): Promise<void> {
  try {
    await prisma.patient.update({
      where: { id: patient.id },
      data: {
        email: patient.email?.trim().toLowerCase() || null,
        ...(patient.passwordHash ? { passwordHash: patient.passwordHash } : {}),
        fullName: patient.fullName,
        phone: patient.phone,
        cpf: patient.cpf,
        gender: patient.gender,
        address: patient.address,
        emergencyContact: patient.emergencyContact,
      },
    });
  } catch (err) {
    console.warn("[AuthLookup] Aviso não-crítico ao re-criptografar conta paciente legada:", err);
  }
}

/**
 * Localiza um paciente pelo CPF normalizado (somente dígitos) de forma compatível com
 * criptografia aleatória em repouso (`Patient.cpf` usa AES-256-GCM com IV aleatório,
 * portanto cláusulas `where: { cpf: ... }` no SQL não encontram correspondência).
 */
export async function findPatientByNormalizedCpf(
  rawCpf: string | null | undefined,
  excludePatientId?: string,
  db: Pick<typeof prisma, "patient"> = prisma
): Promise<{ id: string; cpf: string | null } | null> {
  const digits = (rawCpf || "").replace(/\D/g, "");
  if (!digits) return null;

  const candidates = await db.patient.findMany({
    where: {
      cpf: { not: null },
      ...(excludePatientId ? { id: { not: excludePatientId } } : {}),
    },
    select: { id: true, cpf: true },
  });

  for (const row of candidates) {
    if (!row.cpf) continue;
    const storedDigits = row.cpf.replace(/\D/g, "");
    if (storedDigits && storedDigits === digits) {
      return row;
    }
  }

  return null;
}
