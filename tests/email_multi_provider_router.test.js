const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const ts = require("typescript");

function loadEmailModules() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "psi-email-router-"));
  const nmTarget = path.join(process.cwd(), "node_modules");
  const nmLink = path.join(tempDir, "node_modules");
  if (!fs.existsSync(nmLink)) {
    fs.symlinkSync(nmTarget, nmLink, process.platform === "win32" ? "junction" : "dir");
  }

  const files = [
    ["src/lib/secrets.ts", "secrets.js"],
    ["src/lib/integrations-health.ts", "integrations-health.js"],
    ["src/lib/email/types.ts", "types.js"],
    ["src/lib/email/registry.ts", "registry.js"],
  ];

  // Stub simples para @/lib/prisma no teste unitário puro
  fs.writeFileSync(
    path.join(tempDir, "prisma.js"),
    "module.exports = { prisma: {} };\n",
    "utf8"
  );

  for (const [relIn, outName] of files) {
    const absIn = path.join(process.cwd(), relIn);
    const source = fs.readFileSync(absIn, "utf8");
    const transpiled = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
      },
      fileName: absIn,
    });
    const rewritten = transpiled.outputText
      .replace(/@\/lib\/prisma/g, "./prisma")
      .replace(/@\/lib\/secrets/g, "./secrets")
      .replace(/@\/lib\/integrations-health/g, "./integrations-health");
    fs.writeFileSync(path.join(tempDir, outName), rewritten, "utf8");
  }

  const secrets = require(path.join(tempDir, "secrets.js"));
  const types = require(path.join(tempDir, "types.js"));
  const registry = require(path.join(tempDir, "registry.js"));
  return { secrets, types, registry, tempDir };
}

test("Roteador Multi-Provedor Gratuito de E-mails (Google, Brevo, Mailjet, Resend, Mailgun, SMTP)", async (t) => {
  const { secrets, types, registry, tempDir } = loadEmailModules();

  t.after(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  await t.test("1. Ordem oficial começa pelo Google/Gmail e inclui Brevo, Mailjet, Resend, Mailgun e SMTP Próprio", () => {
    assert.deepEqual(types.EMAIL_PROVIDER_ORDER, [
      "GMAIL",
      "BREVO",
      "MAILJET",
      "RESEND",
      "MAILGUN",
      "CUSTOM_SMTP",
    ]);
    assert.equal(types.EMAIL_PROVIDERS_META.GMAIL.defaultDailyLimit, 500);
    assert.equal(types.EMAIL_PROVIDERS_META.BREVO.defaultDailyLimit, 300);
    assert.equal(types.EMAIL_PROVIDERS_META.MAILJET.defaultDailyLimit, 200);
    assert.equal(types.EMAIL_PROVIDERS_META.RESEND.defaultDailyLimit, 100);
    assert.equal(types.EMAIL_PROVIDERS_META.MAILGUN.defaultDailyLimit, 100);
    assert.equal(
      types.EMAIL_PROVIDERS_META.BREVO.defaultDailyLimit +
        types.EMAIL_PROVIDERS_META.MAILJET.defaultDailyLimit +
        types.EMAIL_PROVIDERS_META.RESEND.defaultDailyLimit +
        types.EMAIL_PROVIDERS_META.MAILGUN.defaultDailyLimit,
      700
    );
  });

  await t.test("2. Roteamento pula provedores que atingiram limite diário e respeita toggle enforceDailyLimit", () => {
    const today = "2026-12-02";
    const encPass = secrets.encryptSecret("super-secret-pass");
    const makeRec = (overrides) => ({
      id: `id-${overrides.providerKey}`,
      slotNumber: overrides.slotNumber,
      providerKey: overrides.providerKey,
      name: overrides.providerKey,
      isEnabled: true,
      enforceDailyLimit: true,
      dailyLimit: 100,
      sentTodayCount: 0,
      sentTodayDate: today,
      priority: overrides.priority,
      smtpHost: "smtp.example.com",
      smtpPort: 587,
      smtpEncryption: "TLS",
      smtpUser: "user@example.com",
      smtpPassEncrypted: encPass,
      senderEmail: "agenda@clinica.com.br",
      senderName: "Clínica",
      replyTo: null,
      healthStatus: "CONNECTED",
      healthMessage: null,
      lastCheckedAt: null,
      lastTestedAt: null,
      lastSentAt: null,
      updatedAt: new Date(),
      ...overrides,
    });

    const records = [
      // Gmail atingiu 500/500 com limite ATIVADO -> deve ser pulado
      makeRec({
        slotNumber: 1,
        providerKey: "GMAIL",
        priority: 10,
        dailyLimit: 500,
        sentTodayCount: 500,
        enforceDailyLimit: true,
      }),
      // Brevo atingiu 300/300 com limite ATIVADO -> deve ser pulado
      makeRec({
        slotNumber: 2,
        providerKey: "BREVO",
        priority: 20,
        dailyLimit: 300,
        sentTodayCount: 300,
        enforceDailyLimit: true,
      }),
      // Mailjet com 150/200 -> elegível (1º na fila)
      makeRec({
        slotNumber: 3,
        providerKey: "MAILJET",
        priority: 30,
        dailyLimit: 200,
        sentTodayCount: 150,
        enforceDailyLimit: true,
      }),
      // Resend com 120/100 mas toggle enforceDailyLimit=false -> elegível mesmo acima do número!
      makeRec({
        slotNumber: 4,
        providerKey: "RESEND",
        priority: 40,
        dailyLimit: 100,
        sentTodayCount: 120,
        enforceDailyLimit: false,
      }),
      // Mailgun com contador de ONTEM (2026-12-01) -> reset automático para 0 hoje -> elegível!
      makeRec({
        slotNumber: 5,
        providerKey: "MAILGUN",
        priority: 50,
        dailyLimit: 100,
        sentTodayCount: 100,
        sentTodayDate: "2026-12-01",
        enforceDailyLimit: true,
      }),
    ];

    const selected = registry.selectOrderedRoutingCandidates(records, today);
    assert.deepEqual(
      selected.limitExhausted.map((r) => r.providerKey),
      ["GMAIL", "BREVO"]
    );
    assert.deepEqual(
      selected.eligible.map((r) => r.providerKey),
      ["MAILJET", "RESEND", "MAILGUN"]
    );

    const dtos = records.map((r) => registry.mapRecordToEmailProviderDTO(r, today));
    const mailgunDto = dtos.find((d) => d.providerKey === "MAILGUN");
    assert.equal(mailgunDto.sentTodayCount, 0, "Contador de ontem deve zerar automaticamente");
    assert.equal(mailgunDto.remainingToday, 100);

    const resendDto = dtos.find((d) => d.providerKey === "RESEND");
    assert.equal(resendDto.remainingToday, null, "Sem limite retorna remainingToday=null");
    assert.equal(resendDto.limitReached, false);

    const summary = registry.buildEmailRouterSummary(dtos, today);
    assert.equal(summary.hasUnlimitedActive, true);
    assert.equal(summary.readyToSendCount, 3);
    assert.equal(summary.freePoolPotentialDaily, 1200);
  });

  await t.test("3. APIs administrativas exigem requireAdmin, Zod, criptografia e AuditLog", () => {
    const providersRoute = fs.readFileSync(
      path.join(process.cwd(), "src/app/api/admin/integrations/email/providers/route.ts"),
      "utf8"
    );
    assert.match(providersRoute, /requireAdmin\(\)/);
    assert.match(providersRoute, /updateEmailProviderSchema/);
    assert.match(providersRoute, /EMAIL_PROVIDER_UPDATED/);

    const testRoute = fs.readFileSync(
      path.join(process.cwd(), "src/app/api/admin/integrations/email/providers/[provider]/test/route.ts"),
      "utf8"
    );
    assert.match(testRoute, /requireAdmin\(\)/);
    assert.match(testRoute, /testProviderSchema/);
    assert.match(testRoute, /verifyOrTestEmailProvider/);
  });

  await t.test("4. UI em linha, toggles, contador, página dedicada por provedor e inclusão no backup", () => {
    const tabSrc = fs.readFileSync(
      path.join(process.cwd(), "src/components/integrations/email-providers-tab.tsx"),
      "utf8"
    );
    assert.match(tabSrc, /Roteamento entre Múltiplos Provedores Gratuitos/);
    assert.match(tabSrc, /Adicionar Provedor/);
    assert.match(tabSrc, /Verificar Conexão/);
    assert.doesNotMatch(tabSrc, /Enviar E-mail de Teste/);
    assert.match(tabSrc, /enforceDailyLimit/);
    assert.match(tabSrc, /\/admin\/integracoes\/email\/\$\{provider\.slug\}/);

    const integracoesPage = fs.readFileSync(
      path.join(process.cwd(), "src/app/admin/integracoes/page.tsx"),
      "utf8"
    );
    assert.match(integracoesPage, /<EmailProvidersTab\b/);

    const providerPage = fs.readFileSync(
      path.join(process.cwd(), "src/app/admin/integracoes/email/[provider]/page.tsx"),
      "utf8"
    );
    assert.match(providerPage, /EmailProviderConfigPage/);

    const backupSrc = fs.readFileSync(
      path.join(process.cwd(), "src/lib/backup.ts"),
      "utf8"
    );
    assert.match(backupSrc, /"emailProviderConfigs"/);
    assert.match(backupSrc, /tx\.emailProviderConfig\.findMany/);
    assert.match(backupSrc, /tx\.emailProviderConfig\.deleteMany/);
    assert.match(backupSrc, /tx\.emailProviderConfig\.createMany/);
  });
});
