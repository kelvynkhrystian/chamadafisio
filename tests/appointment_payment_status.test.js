import { test } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { isAppointmentPaymentOutstanding } from "../src/lib/appointment-payment.ts";

test("A confirmação exige aprovação apenas para uma cobrança individual de valor positivo", () => {
  assert.equal(isAppointmentPaymentOutstanding(null), false);
  assert.equal(isAppointmentPaymentOutstanding({ amountCents: 0, status: "PENDING" }), false);
  assert.equal(isAppointmentPaymentOutstanding({ amountCents: 14000, status: "PENDING" }), true);
  assert.equal(isAppointmentPaymentOutstanding({ amountCents: 14000, status: "REJECTED" }), true);
  assert.equal(isAppointmentPaymentOutstanding({ amountCents: 14000, status: "APPROVED" }), false);
});

test("Validação estrutural: Opções de Pagamento no Agendamento Admin", () => {
  const agendaPage = readFileSync(
    resolve(process.cwd(), "src/app/admin/agenda/page.tsx"),
    "utf-8"
  );

  // 1. O checkbox antigo isolado de cortesia foi removido/substituído pela seção completa
  assert.ok(
    !agendaPage.includes("Tornar esta sessão específica gratuita (cortesia pontual)"),
    "O checkbox antigo de cortesia deve ser removido conforme solicitado pelo usuário"
  );

  // 2. Opções de pagamento implementadas
  assert.ok(
    agendaPage.includes("paymentStatusChoice"),
    "Deve conter o estado paymentStatusChoice no modal de agendamento"
  );
  assert.ok(
    agendaPage.includes("paymentMethodChoice"),
    "Deve conter o estado paymentMethodChoice"
  );
  assert.ok(
    agendaPage.includes("A pagar"),
    "Deve exibir opção 'A pagar' no seletor"
  );
  assert.ok(
    agendaPage.includes("Pago"),
    "Deve exibir opção 'Pago' no seletor"
  );
  assert.ok(
    agendaPage.includes("Em espera"),
    "Deve exibir opção 'Em espera' no seletor"
  );
  assert.ok(
    agendaPage.includes("Cortesia"),
    "Deve exibir opção 'Cortesia' no seletor"
  );

  // 3. Revisão exibe a condição de pagamento
  assert.ok(
    agendaPage.includes("Condição de Pagamento") || agendaPage.includes("Pagamento"),
    "Etapa de revisão deve exibir a condição de pagamento selecionada"
  );
});

test("Validação estrutural: API de agendamento cria a cobrança na mesma transação da consulta", () => {
  const routeContent = readFileSync(
    resolve(process.cwd(), "src/app/api/appointments/route.ts"),
    "utf-8"
  );

  assert.ok(
    routeContent.includes("paymentStatusChoice"),
    "createAppointmentSchema deve aceitar paymentStatusChoice"
  );
  assert.match(routeContent, /createAtomicAppointment\(\{[\s\S]*?payment: \{/);
  const scheduleSource = readFileSync(resolve(process.cwd(), "src/lib/schedule.ts"), "utf-8");
  assert.match(scheduleSource, /tx\.appointment\.create\([\s\S]*?payment: payment \? \{ create: \{ \.\.\.payment, patientId \} \}/);
});

test("Validação estrutural: Portal do Paciente exibe faturas e cobranças a pagar", () => {
  const financePage = readFileSync(
    resolve(process.cwd(), "src/app/paciente/financeiro/page.tsx"),
    "utf-8"
  );

  assert.ok(
    financePage.includes("Faturas em Aberto (A Pagar)"),
    "Portal do paciente deve exibir seção de faturas em aberto a pagar"
  );
  assert.ok(
    financePage.includes("A pagar"),
    "Status deve indicar 'A pagar' para faturas pendentes"
  );

  const patientDash = readFileSync(
    resolve(process.cwd(), "src/app/paciente/page.tsx"),
    "utf-8"
  );

  assert.ok(
    patientDash.includes("A pagar"),
    "Dashboard do paciente deve exibir badge 'A pagar' na consulta pendente"
  );
});

test("Validação estrutural: Botão 'Novo Agendamento' no menu da esquerda abre o modal", () => {
  const layoutContent = readFileSync(
    resolve(process.cwd(), "src/app/admin/layout.tsx"),
    "utf-8"
  );

  assert.ok(
    layoutContent.includes("/admin/agenda?novo=true"),
    "Botão da barra lateral deve apontar para /admin/agenda?novo=true"
  );
  assert.ok(
    layoutContent.includes("psi:open-new-appointment"),
    "Botão da barra lateral deve despachar o evento psi:open-new-appointment para abertura imediata"
  );

  const agendaPage = readFileSync(
    resolve(process.cwd(), "src/app/admin/agenda/page.tsx"),
    "utf-8"
  );

  assert.ok(
    agendaPage.includes("novo") && agendaPage.includes("psi:open-new-appointment"),
    "Página de agenda deve ouvir o evento psi:open-new-appointment e o parâmetro novo na URL"
  );
});
