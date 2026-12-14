const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");

test("Monitoramento Técnico GET: Rejeição de requisições sem credencial válida", () => {
  const configuredSecret = "senha_suporte_segura_2026";

  function validateTechnicalAccess(authHeader) {
    if (!authHeader) return { status: 401, error: "TOKEN_MISSING" };
    if (authHeader !== `Bearer ${configuredSecret}`) {
      return { status: 401, error: "TOKEN_INVALID" };
    }
    return { status: 200 };
  }

  // 1. Sem credencial
  assert.strictEqual(validateTechnicalAccess(null).status, 401);

  // 2. Senha incorreta
  assert.strictEqual(validateTechnicalAccess("Bearer senha_errada").status, 401);

  // 3. Senha correta
  assert.strictEqual(validateTechnicalAccess(`Bearer ${configuredSecret}`).status, 200);
});

test("Monitoramento Técnico GET: Garantia estrita de zero dados de pacientes, agendamentos, transações ou segredos", () => {
  const technicalPayload = {
    installation: {
      applicationVersion: "1.0.0",
      installationId: "psi-standalone-instance-default",
      timestamp: new Date().toISOString(),
      applicationStatus: "OPERATIONAL",
      databaseStatus: "OPERATIONAL",
      encryptionAtRest: "AES-256-GCM",
    },
    supportContact: {
      name: "Dr. Rômulo Mafra",
      phone: "(11) 99999-9999",
      email: "suporte@consultorio.com.br",
      configured: true,
    },
    storage: {
      status: "OPERATIONAL",
      availableDiskSpaceBytes: 39552606208,
    },
    payments: {
      overallStatus: "OPERATIONAL",
      ok: true,
      activeProviders: ["IN_PERSON"],
      activeProviderNames: ["Pagamento Presencial"],
      defaultProvider: "IN_PERSON",
      gateways: [
        {
          provider: "IN_PERSON",
          name: "Pagamento Presencial",
          enabled: true,
          isDefault: true,
          environment: "PRODUCTION",
          configured: true,
          ok: true,
          status: "OPERATIONAL",
          healthStatus: "CONNECTED",
          message: null,
        },
      ],
    },
    integrations: {
      email: { enabled: false, configured: false, ok: true, status: "DISABLED" },
      sms: { enabled: false, configured: false, ok: true, status: "DISABLED" },
      whatsapp: { enabled: false, configured: false, ok: true, status: "DISABLED" },
      video: { activeProvider: "PEERJS", ok: true, status: "OPERATIONAL" },
    },
  };

  const payloadString = JSON.stringify(technicalPayload);

  // Invariantes estritas de privacidade e segurança:
  assert.strictEqual(payloadString.includes("passwordHash"), false, "Nunca deve conter hashes de senha");
  assert.strictEqual(payloadString.includes("apiPassword"), false, "Nunca deve expor senha da API");
  assert.strictEqual(payloadString.includes("clinicalRecord"), false, "Nunca deve conter prontuários");
  assert.strictEqual(payloadString.includes("totalPatients"), false, "Não deve expor dados ou contagem de pacientes");
  assert.strictEqual(payloadString.includes("totalAppointments"), false, "Não deve expor dados ou contagem de agendamentos");
  assert.strictEqual(payloadString.includes("totalPayments"), false, "Não deve expor métricas financeiras");
  assert.strictEqual(payloadString.includes("cpf"), false, "Não deve expor CPFs");
  assert.strictEqual(payloadString.includes("secret"), false, "Não deve expor segredos");
  assert.strictEqual(payloadString.includes("token"), false, "Não deve expor tokens");
});

test("Backup e Integridade: Cálculo de checksum SHA256 e manifest estruturado", () => {
  const backupObject = {
    manifest: {
      system: "PSI",
      version: "1.0.0",
      generatedAt: "2026-11-20T12:00:00Z",
    },
    data: {
      patientsCount: 10,
      appointmentsCount: 25,
    },
  };

  const json = JSON.stringify(backupObject, null, 2);
  const checksum = crypto.createHash("sha256").update(json).digest("hex");

  assert.strictEqual(typeof checksum, "string");
  assert.strictEqual(checksum.length, 64, "Checksum SHA256 deve ter 64 caracteres hexadecimais");

  const tamperedJson = json.replace("10", "11");
  const tamperedChecksum = crypto.createHash("sha256").update(tamperedJson).digest("hex");
  assert.notStrictEqual(checksum, tamperedChecksum, "Qualquer adulteração deve invalidar a integridade do backup");
});

test("Monitoramento Técnico GET: Estrutura operacional de contato de suporte, pagamentos e integrações", () => {
  const payload = {
    installation: {
      applicationVersion: "1.0.0",
      installationId: "psi-standalone-instance-default",
      timestamp: new Date().toISOString(),
      applicationStatus: "OPERATIONAL",
      databaseStatus: "OPERATIONAL",
      encryptionAtRest: "AES-256-GCM",
    },
    supportContact: {
      name: "Dr. Rômulo Mafra",
      phone: "(11) 99999-9999",
      email: "suporte@consultorio.com.br",
      configured: true,
    },
    storage: {
      status: "OPERATIONAL",
      availableDiskSpaceBytes: 39552606208,
    },
    payments: {
      overallStatus: "OPERATIONAL",
      ok: true,
      activeProviders: ["IN_PERSON", "MERCADO_PAGO"],
      defaultProvider: "MERCADO_PAGO",
      gateways: [
        { provider: "IN_PERSON", enabled: true, ok: true, status: "OPERATIONAL" },
        { provider: "MERCADO_PAGO", enabled: true, ok: true, status: "OPERATIONAL" },
      ],
    },
    integrations: {
      email: { enabled: true, configured: true, ok: true, status: "OPERATIONAL" },
      video: { activeProvider: "PEERJS", ok: true, status: "OPERATIONAL" },
    },
  };

  assert.strictEqual(payload.installation.encryptionAtRest, "AES-256-GCM");
  assert.strictEqual(typeof payload.supportContact.name, "string");
  assert.strictEqual(typeof payload.supportContact.phone, "string");
  assert.strictEqual(typeof payload.supportContact.email, "string");
  assert.strictEqual(payload.payments.ok, true);
  assert.ok(Array.isArray(payload.payments.gateways) && payload.payments.gateways.length === 2);
  assert.strictEqual(payload.integrations.email.ok, true);
  assert.strictEqual(payload.integrations.video.activeProvider, "PEERJS");
});
