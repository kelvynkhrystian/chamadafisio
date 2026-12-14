const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const root = process.cwd();

function loadTsModule(relPath) {
  const absPath = path.join(root, relPath);
  const source = fs.readFileSync(absPath, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: absPath,
  });

  const mod = { exports: {} };
  const fn = new Function("exports", "require", "module", "__filename", "__dirname", outputText);
  fn(mod.exports, require, mod, absPath, path.dirname(absPath));
  return mod.exports;
}

const ux = loadTsModule("src/lib/ux-helpers.ts");

test("1. Lei de Postel: normalização flexível de telefone brasileiro (+55, 0+DDD, fixo e celular)", () => {
  assert.strictEqual(ux.normalizeBrazilianPhoneInput("+55 (11) 99999-8888"), "(11) 99999-8888");
  assert.strictEqual(ux.normalizeBrazilianPhoneInput("5511999998888"), "(11) 99999-8888");
  assert.strictEqual(ux.normalizeBrazilianPhoneInput("011999998888"), "(11) 99999-8888");
  assert.strictEqual(ux.normalizeBrazilianPhoneInput("1133334444"), "(11) 3333-4444");
  assert.strictEqual(ux.normalizeBrazilianPhoneInput("11987654321"), "(11) 98765-4321");
  assert.strictEqual(ux.normalizeBrazilianPhoneInput(""), "");

  assert.strictEqual(ux.normalizeCpfInput("12345678901"), "123.456.789-01");
  assert.strictEqual(ux.normalizeCpfInput("123.456.789-01 extra"), "123.456.789-01");
});

test("2. Limiar de Doherty & Zeigarnik: força de senha em tempo real e contador MM:SS", () => {
  assert.strictEqual(ux.evaluatePasswordStrength("").score, 0);
  assert.strictEqual(ux.evaluatePasswordStrength("12345").isValidMinLength, false);
  assert.strictEqual(ux.evaluatePasswordStrength("12345").score, 1);
  assert.ok(ux.evaluatePasswordStrength("SenhaForte123!").score >= 3);
  assert.strictEqual(ux.evaluatePasswordStrength("SenhaForte123!").isValidMinLength, true);

  assert.strictEqual(ux.formatCountdown(14 * 60 * 1000 + 32 * 1000), "14:32");
  assert.strictEqual(ux.formatCountdown(65_000), "01:05");
  assert.strictEqual(ux.formatCountdown(0), "00:00");
  assert.strictEqual(ux.formatCountdown(-5000), "00:00");
});

test("3. Regra do Pico-Fim: geração de link Google Calendar e arquivo RFC 5545 (.ics)", () => {
  const params = {
    title: "Psicoterapia Individual — Dra. Helena",
    description: "Consulta confirmada no PSI.",
    location: "Teleconsulta Online",
    startAtIso: "2026-11-28T14:00:00.000Z",
    endAtIso: "2026-11-28T15:00:00.000Z",
  };

  const gcal = ux.buildGoogleCalendarUrl(params);
  assert.ok(gcal.startsWith("https://calendar.google.com/calendar/render?"));
  assert.ok(gcal.includes("dates=20261128T140000Z%2F20261128T150000Z"));
  assert.ok(gcal.includes("Teleconsulta+Online"));

  const ics = ux.buildAppointmentIcsContent(params);
  assert.ok(ics.includes("BEGIN:VCALENDAR"));
  assert.ok(ics.includes("DTSTART:20261128T140000Z"));
  assert.ok(ics.includes("DTEND:20261128T150000Z"));
  assert.ok(ics.includes("SUMMARY:Psicoterapia Individual — Dra. Helena"));
  assert.ok(ics.includes("END:VCALENDAR"));
});

test("4. Lei da Conectividade Uniforme aplicada em todos os formulários extensos do app", () => {
  const stepProgressFiles = [
    "src/app/admin/agenda/page.tsx",
    "src/components/forms/FormBuilder.tsx",
    "src/app/admin/pacotes/page.tsx",
    "src/app/admin/servicos/page.tsx",
    "src/app/paciente/anamnese/page.tsx",
  ];

  for (const rel of stepProgressFiles) {
    const src = fs.readFileSync(path.join(root, rel), "utf8");
    assert.ok(
      src.includes("StepProgress"),
      `${rel} deve utilizar o componente conectado StepProgress`
    );
  }
});

test("5. Contratos das Leis de UX aplicadas em /agendar, /paciente, /login, /cadastro e /admin", () => {
  const agendar = fs.readFileSync(path.join(root, "src/app/agendar/page.tsx"), "utf8");
  assert.ok(agendar.includes("formatCountdown"), "/agendar deve exibir contador regressivo da reserva temporária");
  assert.ok(agendar.includes("buildGoogleCalendarUrl") && agendar.includes("buildAppointmentIcsContent"), "/agendar deve oferecer Google Calendar e .ics no sucesso");
  assert.ok(agendar.includes("Mais procurado"), "/agendar deve aplicar Efeito Von Restorff no serviço principal");
  assert.ok(agendar.includes("sm:hidden fixed bottom-0"), "/agendar deve incluir barra sticky no polegar no mobile (Lei de Fitts)");

  const picker = fs.readFileSync(path.join(root, "src/components/booking/booking-date-time-picker.tsx"), "utf8");
  assert.ok(picker.includes("availableSlots") && picker.includes("showUnavailable"), "DateTimePicker deve destacar apenas horários livres por padrão");

  const login = fs.readFileSync(path.join(root, "src/app/login/page.tsx"), "utf8");
  const cadastro = fs.readFileSync(path.join(root, "src/app/cadastro/page.tsx"), "utf8");
  assert.strictEqual(login.includes('fetch("/api/profile"'), false, "/login não deve mais disparar 404 em /api/profile");
  assert.strictEqual(cadastro.includes('fetch("/api/profile"'), false, "/cadastro não deve mais disparar 404 em /api/profile");

  const paciente = fs.readFileSync(path.join(root, "src/app/paciente/page.tsx"), "utf8");
  assert.ok(paciente.includes("Antes da sua consulta"), "/paciente deve exibir pendências Zeigarnik antes da sessão");
  assert.ok(
    paciente.indexOf("Seu Próximo Atendimento") < paciente.indexOf("ATALHOS RÁPIDOS DO PACIENTE"),
    "/paciente deve exibir o Próximo Atendimento acima dos atalhos secundários (Posição Serial)"
  );

  const adminHome = fs.readFileSync(path.join(root, "src/app/admin/page.tsx"), "utf8");
  assert.ok(adminHome.includes("Próximo atendimento"), "/admin deve destacar o próximo atendimento (Pareto)");

  const adminLayout = fs.readFileSync(path.join(root, "src/app/admin/layout.tsx"), "utf8");
  assert.ok(adminLayout.includes("Ctrl K") && adminLayout.includes("quickCommandItems"), "/admin/layout deve oferecer paleta de busca rápida Ctrl+K");
});

test("6. Exclusão segura de pacotes: DELETE /api/packages/[id] restrito a ADMIN, atômico, auditado e exposto na UI", () => {
  const deleteApi = fs.readFileSync(path.join(root, "src/app/api/packages/[id]/route.ts"), "utf8");
  assert.ok(deleteApi.includes("requireAdmin()"), "Exclusão de pacote deve exigir papel ADMIN");
  assert.ok(deleteApi.includes("isRestoreInProgress()"), "Exclusão deve respeitar trava de restauração");
  assert.ok(deleteApi.includes("prisma.$transaction"), "Exclusão deve ser atômica via $transaction");
  assert.ok(deleteApi.includes("appointmentHold.deleteMany"), "Exclusão deve liberar holds vinculados");
  assert.ok(deleteApi.includes("PACKAGE_DELETED"), "Exclusão deve registrar auditoria PACKAGE_DELETED");

  const pacotesUi = fs.readFileSync(path.join(root, "src/app/admin/pacotes/page.tsx"), "utf8");
  assert.ok(
    pacotesUi.includes("handleOpenDeleteModal") &&
      pacotesUi.includes("Confirmar Exclusão") &&
      pacotesUi.includes("method: \"DELETE\""),
    "Página /admin/pacotes deve oferecer exclusão de pacotes com modal de confirmação"
  );
});
