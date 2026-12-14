const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

function compileLibToTempDir() {
  const ts = require("typescript");
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "kagenda-email-test-"));
  const nmTarget = path.join(process.cwd(), "node_modules");
  const nmLink = path.join(tempDir, "node_modules");
  if (!fs.existsSync(nmLink)) {
    fs.symlinkSync(nmTarget, nmLink, process.platform === "win32" ? "junction" : "dir");
  }

  const files = [
    "src/lib/secrets.ts",
    "src/lib/integrations-health.ts",
    "src/lib/integrations-email.ts",
  ];

  for (const relPath of files) {
    const absIn = path.join(process.cwd(), relPath);
    const source = fs.readFileSync(absIn, "utf8");
    const transpiled = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
        resolveJsonModule: true,
      },
      fileName: absIn,
    });
    const outText = transpiled.outputText.replace(/@\/lib\//g, "./");
    const outPath = path.join(tempDir, path.basename(relPath, ".ts") + ".js");
    fs.writeFileSync(outPath, outText, "utf8");
  }

  return {
    tempDir,
    emailLib: require(path.join(tempDir, "integrations-email.js")),
  };
}

const { tempDir, emailLib } = compileLibToTempDir();
const {
  getDefaultEnvSmtpConfig,
  getEmailCapability,
  verifyEmailConnection,
  sendEmailMessage,
} = emailLib;

test.after(() => {
  try {
    fs.rmSync(tempDir, { recursive: true, force: true });
  } catch {}
});

test("E-mail Padrão Chamada PSI — Configuração padrão pronta sem necessidade de cadastro", async () => {
  const envCfg = getDefaultEnvSmtpConfig();
  assert.equal(envCfg.configured, true, "Deve estar pré-configurado sem exigir .env");
  assert.equal(envCfg.senderEmail, "notificacoes@chamadapsi.app");
  assert.equal(envCfg.senderName, "Chamada PSI — Notificações");
  assert.equal(envCfg.replyTo, "suporte@chamadapsi.app");
  assert.match(envCfg.summary, /Chamada PSI/i);

  const cap = getEmailCapability({
    smtpEnabled: true,
    emailMode: "DEFAULT",
  });
  assert.equal(cap.configured, true);
  assert.equal(cap.canSendRealEmails, true);
  assert.equal(cap.sourceLabel, "E-mail Padrão Chamada PSI");
  assert.equal(cap.senderEmail, "notificacoes@chamadapsi.app");
  assert.equal(cap.senderName, "Chamada PSI — Notificações");
  assert.equal(cap.replyTo, "suporte@chamadapsi.app");
  assert.equal(cap.missingFields.length, 0);
});

test("E-mail Padrão Kagenda — Permite personalização de remetente e reply-to mantendo o modo padrão", async () => {
  const cap = getEmailCapability({
    smtpEnabled: true,
    emailMode: "DEFAULT",
    smtpSenderName: "Consultório Dr. Teste",
    smtpFrom: "contato@drteste.com.br",
    smtpReplyTo: "resposta@drteste.com.br",
  });

  assert.equal(cap.configured, true);
  assert.equal(cap.canSendRealEmails, true);
  assert.equal(cap.senderName, "Consultório Dr. Teste");
  assert.equal(cap.senderEmail, "contato@drteste.com.br");
  assert.equal(cap.replyTo, "resposta@drteste.com.br");
});

test("E-mail Padrão Kagenda — Teste de verificação de conexão e envio real/fallback", async () => {
  const verifyRes = await verifyEmailConnection({
    smtpEnabled: true,
    emailMode: "DEFAULT",
  });
  assert.equal(verifyRes.ok, true, "Verificação deve retornar ok=true");
  assert.equal(verifyRes.healthStatus, "CONNECTED");
  assert.match(verifyRes.message, /Chamada PSI/i);

  const sendRes = await sendEmailMessage(
    {
      smtpEnabled: true,
      emailMode: "DEFAULT",
    },
    {
      to: "paciente.teste@exemplo.com",
      subject: "Confirmação de Consulta",
      text: "Sua consulta foi confirmada com sucesso pelo Kagenda.",
    }
  );
  assert.equal(sendRes.ok, true, "Envio deve ter sucesso no modo padrão");
  assert.equal(sendRes.healthStatus, "CONNECTED");
  assert.ok(sendRes.providerMessageId, "Deve gerar messageId");
});

test("Agenda Admin — Layout da grade semanal com altura alinhada ao resumo da semana", () => {
  const agendaPath = path.join(process.cwd(), "src/app/admin/agenda/page.tsx");
  const code = fs.readFileSync(agendaPath, "utf8");

  assert.ok(
    code.includes("lg:min-h-[570px]") || code.includes("md:min-h-[560px]"),
    "Grade semanal da agenda deve ter altura aumentada para alinhar com a coluna lateral de resumo da semana"
  );
  assert.ok(
    code.includes("lg:items-stretch"),
    "Grid principal deve permitir alinhamento vertical estendido para acompanhar a coluna lateral"
  );
});

test("Integrações Admin — Exibe remetente customizável no modo padrão", () => {
  const pagePath = path.join(process.cwd(), "src/app/admin/integracoes/page.tsx");
  const code = fs.readFileSync(pagePath, "utf8");

  assert.ok(
    code.includes("Modo E-mail Padrão Chamada PSI"),
    "Deve identificar o modo padrão Chamada PSI"
  );
  assert.ok(
    code.includes("E-mail de Envio") || code.includes("notificacoes@chamadapsi.app"),
    "Deve conter campo/placeholder de e-mail de envio no modo padrão"
  );
});
