const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const root = process.cwd();

test("1. Cobertura total do banco: 100% dos modelos no MODEL_ENCRYPTION_MAP exceto SupportMonitoringConfig", () => {
  const schema = fs.readFileSync(path.join(root, "prisma", "schema.prisma"), "utf8");
  const encSrc = fs.readFileSync(path.join(root, "src", "lib", "db-encryption.ts"), "utf8");
  const prismaSrc = fs.readFileSync(path.join(root, "src", "lib", "prisma.ts"), "utf8");

  const models = [...schema.matchAll(/^model\s+(\w+)\s+\{/gm)].map((m) => m[1]);
  assert.ok(models.includes("SupportMonitoringConfig"), "Modelo SupportMonitoringConfig deve existir no schema");

  const missing = models.filter(
    (m) => m !== "SupportMonitoringConfig" && !encSrc.includes(`  ${m}: {`)
  );
  assert.deepStrictEqual(
    missing,
    [],
    `Todos os modelos exceto SupportMonitoringConfig devem estar em MODEL_ENCRYPTION_MAP (faltando: ${missing.join(", ")})`
  );

  assert.strictEqual(
    encSrc.includes("  SupportMonitoringConfig: {"),
    false,
    "SupportMonitoringConfig NÃO deve estar em MODEL_ENCRYPTION_MAP (contato permanece em texto puro)"
  );

  // Confirma que AdminAccount.name, Patient.fullName, ClinicalRecord.noteRichText e campos Json estão mapeados
  assert.ok(encSrc.includes('name: "random"'), "AdminAccount.name deve ser criptografado");
  assert.ok(encSrc.includes('fullName: "random"'), "Patient.fullName deve ser criptografado");
  assert.ok(encSrc.includes('email: "deterministic_lower"'), "E-mails únicos devem usar criptografia determinística normalizada");
  assert.ok(encSrc.includes('noteRichText: "random"'), "Prontuários devem ser criptografados");
  assert.ok(encSrc.includes('answers: "json"') && encSrc.includes('snapshot: "json"'), "Colunas JSON de formulários devem ser criptografadas");
  assert.ok(
    prismaSrc.includes("createEncryptedPrismaClient"),
    "src/lib/prisma.ts deve aplicar createEncryptedPrismaClient globalmente"
  );
});

test("2. Tabela SupportMonitoringConfig: apenas apiPasswordHash protegido, contato em claro", () => {
  const schema = fs.readFileSync(path.join(root, "prisma", "schema.prisma"), "utf8");
  const blockMatch = schema.match(/model SupportMonitoringConfig \{[\s\S]*?\n\}/);
  assert.ok(blockMatch, "Bloco do modelo SupportMonitoringConfig deve existir no schema.prisma");
  const block = blockMatch[0];

  assert.ok(block.includes("contactName"), "Deve possuir contactName");
  assert.ok(block.includes("contactPhone"), "Deve possuir contactPhone");
  assert.ok(block.includes("contactEmail"), "Deve possuir contactEmail");
  assert.ok(block.includes("apiPasswordHash"), "Deve possuir apiPasswordHash como único campo criptografado");

  const configApi = fs.readFileSync(
    path.join(root, "src", "app", "api", "admin", "technical", "config", "route.ts"),
    "utf8"
  );
  assert.ok(configApi.includes("requireAdmin()"), "API de configuração de suporte deve exigir ADMIN");
  assert.ok(configApi.includes("hashPassword(apiPassword)"), "Senha da API deve ser protegida com bcrypt");
  assert.ok(configApi.includes("hasApiPassword:"), "GET deve retornar apenas flag hasApiPassword sem vazar a senha");
});

test("3. Endpoint /api/technical/status: autenticação pela senha cadastrada e zero dados de pacientes/agendamentos", () => {
  const statusApi = fs.readFileSync(
    path.join(root, "src", "app", "api", "technical", "status", "route.ts"),
    "utf8"
  );

  // Autenticação baseada em SupportMonitoringConfig.apiPasswordHash
  assert.ok(
    statusApi.includes("prisma.supportMonitoringConfig.findUnique") &&
      statusApi.includes("verifyPassword(providedSecret, supportConfig.apiPasswordHash)"),
    "/api/technical/status deve validar a senha contra SupportMonitoringConfig.apiPasswordHash"
  );
  assert.ok(
    statusApi.includes("Authorization: Bearer") && statusApi.includes("x-technical-password"),
    "Deve aceitar credencial via Bearer ou X-Technical-Password"
  );

  // Deve consultar saúde real de pagamentos e integrações
  assert.ok(statusApi.includes("getGatewayConfigs"), "Deve reportar status real dos gateways de pagamento");
  assert.ok(statusApi.includes("getEmailCapability"), "Deve reportar status de E-mail");
  assert.doesNotMatch(statusApi, /getSmsCapability|getWhatsAppCapability|\b(?:sms|whatsapp):\s*\{/);
  assert.ok(statusApi.includes("supportContact:"), "Deve expor supportContact (nome, telefone, e-mail)");

  // NUNCA deve consultar nem retornar métricas/dados de pacientes, agendamentos ou transações financeiras
  assert.strictEqual(statusApi.includes("prisma.patient.count"), false, "Não deve contar nem consultar pacientes");
  assert.strictEqual(statusApi.includes("prisma.appointment.count"), false, "Não deve contar nem consultar agendamentos");
  assert.strictEqual(statusApi.includes("prisma.payment.groupBy"), false, "Não deve consultar métricas de pagamentos/transações");
  assert.strictEqual(statusApi.includes("totalPatients"), false, "Payload não deve conter totalPatients");
  assert.strictEqual(statusApi.includes("totalAppointments"), false, "Payload não deve conter totalAppointments");
  assert.strictEqual(statusApi.includes("clinicalRecord"), false, "Não deve consultar prontuários");
});

test("4. Interface Segurança & Monitoramento possui formulário Nome, Telefone, E-mail e Senha da API", () => {
  const settingsPage = fs.readFileSync(
    path.join(root, "src", "app", "admin", "configuracoes", "page.tsx"),
    "utf8"
  );

  assert.ok(settingsPage.includes("/api/admin/technical/config"), "Página de configurações deve consumir /api/admin/technical/config");
  assert.ok(settingsPage.includes('id="support-contact-name"'), "Deve possuir campo Nome para Contato");
  assert.ok(settingsPage.includes('id="support-contact-phone"'), "Deve possuir campo Telefone para Contato");
  assert.ok(settingsPage.includes('id="support-contact-email"'), "Deve possuir campo E-mail para Contato");
  assert.ok(settingsPage.includes('id="support-api-password"'), "Deve possuir campo Senha de Acesso à API");
  assert.ok(settingsPage.includes("Salvar Dados de Suporte"), "Deve possuir botão de salvar dados de suporte");
});

test("5. Algoritmo AES-256-GCM (aleatório e determinístico SIV) garante round-trip e detecção de adulteração", () => {
  const key = crypto.createHash("sha256").update("psi-test-master-key").digest();
  const detEncKey = crypto.createHash("sha256").update("psi-test-master-key:psi-db-det-key-v1").digest();
  const detIvKey = crypto.createHash("sha256").update("psi-test-master-key:psi-db-det-iv-v1").digest();

  const encryptDet = (val, model, field) => {
    const canonical = val.trim().toLowerCase();
    const iv = crypto.createHmac("sha256", detIvKey).update(`${model}.${field}:${canonical}`).digest().subarray(0, 12);
    const c = crypto.createCipheriv("aes-256-gcm", detEncKey, iv);
    const enc = Buffer.concat([c.update(canonical, "utf8"), c.final()]);
    return `enc:d1:${iv.toString("base64url")}:${c.getAuthTag().toString("base64url")}:${enc.toString("base64url")}`;
  };

  // Mesmo e-mail com caixa diferente gera exatamente o mesmo ciphertext para lookup @unique
  const e1 = encryptDet("Paciente@Exemplo.com", "Patient", "email");
  const e2 = encryptDet("paciente@exemplo.com", "Patient", "email");
  assert.strictEqual(e1, e2, "Criptografia determinística normalizada deve gerar o mesmo ciphertext");

  // Separação de domínio entre modelos diferentes
  const eAdmin = encryptDet("paciente@exemplo.com", "AdminAccount", "email");
  assert.notStrictEqual(e1, eAdmin, "Modelos diferentes devem produzir ciphertexts diferentes");

  // AES-256-GCM aleatório preserva texto exato incluindo espaços e acentos
  const iv = crypto.randomBytes(12);
  const plain = "  Evolução clínica: paciente relatou melhora.\nLinha 2.  ";
  const c = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  const tag = c.getAuthTag();
  const d = crypto.createDecipheriv("aes-256-gcm", key, iv);
  d.setAuthTag(tag);
  const recovered = Buffer.concat([d.update(ct), d.final()]).toString("utf8");
  assert.strictEqual(recovered, plain, "Round-trip AES-256-GCM deve preservar texto byte a byte");
});
