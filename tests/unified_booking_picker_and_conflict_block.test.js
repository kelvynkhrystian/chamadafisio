const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("1. BookingDateTimePicker: fonte geométrica maior nos horários, Dark Mode e suporte a pacotes", () => {
  const pickerSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/booking/booking-date-time-picker.tsx"),
    "utf8"
  );

  assert.ok(
    pickerSrc.includes("font-heading text-base sm:text-[17px] font-semibold tabular-nums"),
    "Botões de horário devem usar fonte geométrica maior (text-base / 17px) com tabular-nums"
  );
  assert.ok(
    !pickerSrc.includes("font-mono"),
    "Botões de horário não devem usar font-mono pequena"
  );
  assert.ok(
    pickerSrc.includes("dark:bg-[#141414]") && pickerSrc.includes("dark:text-[#F5F5F5]"),
    "Seletor visual deve suportar Dark Mode para modais administrativos"
  );
  assert.ok(
    pickerSrc.includes("alreadySelectedStartAts"),
    "Seletor deve suportar marcação de horários já incluídos em pacotes"
  );
  assert.ok(
    pickerSrc.includes("maxWeeks"),
    "Seletor deve suportar navegação estendida de semanas para pacotes e agenda"
  );
});

test("2. Agenda Admin (/admin/agenda): usa seletor visual do /agendar e remove Encaixe com liberação especial", () => {
  const agendaSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/admin/agenda/page.tsx"),
    "utf8"
  );

  assert.ok(
    agendaSrc.includes("BookingDateTimePicker"),
    "Agenda admin deve reutilizar BookingDateTimePicker do /agendar"
  );
  assert.ok(
    !agendaSrc.includes("Encaixe com liberação especial"),
    "Opção 'Encaixe com liberação especial' deve ser removida do modal de agendamento"
  );
  assert.ok(
    agendaSrc.includes("/api/availability/slots?date="),
    "Modal Novo Agendamento deve consultar horários reais disponíveis no backend"
  );
  assert.ok(
    !agendaSrc.includes("Marcar mais um horário?"),
    "Agendamento normal na agenda deve permanecer para um único horário (sem prompt de pacote)"
  );
});

test("3. Pacotes Admin (/admin/pacotes): usa seletor visual do /agendar e pergunta 'Marcar mais um horário?'", () => {
  const packagesSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/admin/pacotes/page.tsx"),
    "utf8"
  );

  assert.ok(
    packagesSrc.includes("BookingDateTimePicker"),
    "Modal de Pacotes deve usar BookingDateTimePicker"
  );
  assert.ok(
    packagesSrc.includes("Marcar mais um horário?"),
    "Após marcar um dia/horário no pacote, deve perguntar 'Marcar mais um horário?'"
  );
  assert.ok(
    packagesSrc.includes("Sim, marcar mais um horário"),
    "Deve oferecer ação explícita para adicionar outro horário ao pacote"
  );
  assert.ok(
    packagesSrc.includes("alreadySelectedStartAts"),
    "Horários já selecionados no pacote devem ser bloqueados contra duplicidade no seletor"
  );
  assert.ok(
    !packagesSrc.includes("Date.UTC(year"),
    "Pacotes devem usar startAt/endAt reais do servidor sem deslocamento manual de UTC"
  );
});

test("4. Backend: bloqueio estrito de horários ocupados em /api/appointments, schedule.ts e /api/packages", () => {
  const scheduleSrc = fs.readFileSync(
    path.join(process.cwd(), "src/lib/schedule.ts"),
    "utf8"
  );
  assert.ok(
    !scheduleSrc.includes("if (conflicting && !isAdminOverride)"),
    "createAtomicAppointment nunca deve ignorar conflito via isAdminOverride"
  );
  assert.ok(
    scheduleSrc.includes("if (conflicting)") && scheduleSrc.includes("if (conflictingHold)"),
    "createAtomicAppointment deve bloquear tanto agendamentos quanto holds ativos sobrepostos"
  );

  const apptRouteSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/appointments/route.ts"),
    "utf8"
  );
  assert.ok(
    apptRouteSrc.includes("isAdminOverride: false"),
    "POST /api/appointments deve forçar isAdminOverride: false"
  );
  assert.ok(
    apptRouteSrc.includes("HORARIO_JA_OCUPADO") && apptRouteSrc.includes("status: 409"),
    "POST /api/appointments deve mapear HORARIO_JA_OCUPADO para HTTP 409"
  );

  const pkgRouteSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/packages/route.ts"),
    "utf8"
  );
  assert.ok(
    pkgRouteSrc.includes("HORARIO_DUPLICADO") && pkgRouteSrc.includes("conflictingHold"),
    "POST /api/packages deve rejeitar horários duplicados internos e conflitos com holds ativos"
  );
});
