const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

// Helper para transpilar e carregar módulos TypeScript para os testes
function loadTsModule(relativePath) {
  const tsPath = path.join(process.cwd(), relativePath);
  const source = fs.readFileSync(tsPath, "utf8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: tsPath,
  });

  const customRequire = (moduleName) => {
    let resolved = moduleName;
    if (resolved.startsWith("@/")) {
      resolved = path.join(process.cwd(), resolved.replace("@/", "src/"));
    } else if (resolved.startsWith(".")) {
      resolved = path.resolve(path.dirname(tsPath), resolved);
    }

    if (!resolved.endsWith(".ts") && !resolved.endsWith(".js") && !resolved.endsWith(".tsx")) {
      if (fs.existsSync(resolved + ".ts")) resolved += ".ts";
      else if (fs.existsSync(resolved + ".tsx")) resolved += ".tsx";
      else if (fs.existsSync(resolved + ".js")) resolved += ".js";
      else if (fs.existsSync(path.join(resolved, "index.ts"))) resolved = path.join(resolved, "index.ts");
    }

    if (fs.existsSync(resolved)) {
      const rel = path.relative(process.cwd(), resolved);
      return loadTsModule(rel);
    }
    return require(moduleName);
  };

  const moduleObj = { exports: {} };
  const fn = new Function("module", "exports", "require", transpiled.outputText);
  fn(moduleObj, moduleObj.exports, customRequire);
  return moduleObj.exports;
}

test("1. Sistema de Monitor de Saúde 12h — Resolução de Cascata de Vídeo (Google Meet -> Jitsi -> PeerJS)", () => {
  const healthMonitor = loadTsModule("src/lib/health-monitor.ts");

  assert.equal(typeof healthMonitor.resolveVideoFailover, "function");

  // Cenário A: Google Meet operacional -> Mantém Google Meet
  const resA = healthMonitor.resolveVideoFailover("GOOGLE_MEET", {
    GOOGLE_MEET: { provider: "GOOGLE_MEET", ok: true, message: "OK" },
    JITSI: { provider: "JITSI", ok: true, message: "OK" },
    PEERJS: { provider: "PEERJS", ok: true, message: "OK" },
  });
  assert.equal(resA.nextProvider, "GOOGLE_MEET");
  assert.equal(resA.failoverApplied, false);

  // Cenário B: Google Meet offline, Jitsi operacional -> Failover para Jitsi
  const resB = healthMonitor.resolveVideoFailover("GOOGLE_MEET", {
    GOOGLE_MEET: { provider: "GOOGLE_MEET", ok: false, message: "Token expirado" },
    JITSI: { provider: "JITSI", ok: true, message: "meet.jit.si respondendo" },
    PEERJS: { provider: "PEERJS", ok: true, message: "OK" },
  });
  assert.equal(resB.nextProvider, "JITSI");
  assert.equal(resB.failoverApplied, true);
  assert.ok(resB.reason.includes("Jitsi"));

  // Cenário C: Google Meet offline e Jitsi offline -> Failover para PeerJS (Teleconsulta interna)
  const resC = healthMonitor.resolveVideoFailover("GOOGLE_MEET", {
    GOOGLE_MEET: { provider: "GOOGLE_MEET", ok: false, message: "Token expirado" },
    JITSI: { provider: "JITSI", ok: false, message: "Timeout" },
    PEERJS: { provider: "PEERJS", ok: true, message: "Servidor PeerJS ativo" },
  });
  assert.equal(resC.nextProvider, "PEERJS");
  assert.equal(resC.failoverApplied, true);
  assert.ok(resC.reason.includes("PSI Teleconsulta") || resC.reason.includes("PEERJS"));

  // Cenário D: Jitsi ativo e operacional -> Mantém Jitsi sem failover
  const resD = healthMonitor.resolveVideoFailover("JITSI", {
    GOOGLE_MEET: { provider: "GOOGLE_MEET", ok: false, message: "Offline" },
    JITSI: { provider: "JITSI", ok: true, message: "OK" },
    PEERJS: { provider: "PEERJS", ok: true, message: "OK" },
  });
  assert.equal(resD.nextProvider, "JITSI");
  assert.equal(resD.failoverApplied, false);
});

test("2. Sistema de Monitor de Saúde 12h — Avaliação de Gateways de Pagamento e Detecção de Queda Total", () => {
  const healthMonitor = loadTsModule("src/lib/health-monitor.ts");

  assert.equal(typeof healthMonitor.evaluatePaymentHealthSummary, "function");

  // Cenário A: Múltiplos ativos e 1 gateway com falha -> Desativa gateway quebrado
  const itemsA = [
    { providerKey: "IN_PERSON", wasEnabled: true, ok: true, isEnabledAfter: true, autoDisabled: false, message: "OK" },
    { providerKey: "MERCADO_PAGO", wasEnabled: true, ok: false, isEnabledAfter: false, autoDisabled: true, message: "Credenciais inválidas" },
    { providerKey: "ASAAS", wasEnabled: true, ok: true, isEnabledAfter: true, autoDisabled: false, message: "OK" },
  ];
  const evalA = healthMonitor.evaluatePaymentHealthSummary(itemsA);
  assert.equal(evalA.allPaymentsOffline, false);
  assert.equal(evalA.disabledNow.some((d) => d.providerKey === "MERCADO_PAGO"), true);

  // Cenário B: Todos os gateways offline (inclusive presencial) -> Contingência WhatsApp
  const itemsB = [
    { providerKey: "IN_PERSON", wasEnabled: false, ok: false, isEnabledAfter: false, autoDisabled: false, message: "Desativado" },
    { providerKey: "MERCADO_PAGO", wasEnabled: true, ok: false, isEnabledAfter: false, autoDisabled: true, message: "Erro 500" },
    { providerKey: "PAGBANK", wasEnabled: true, ok: false, isEnabledAfter: false, autoDisabled: true, message: "Token inválido" },
  ];
  const evalB = healthMonitor.evaluatePaymentHealthSummary(itemsB);
  assert.equal(evalB.allPaymentsOffline, true);
  assert.ok(evalB.outageMessage.includes("WhatsApp"));
});

test("3. Contingência de Pagamento no Fluxo /agendar e API de Confirmação", () => {
  // 1. Mensagem de contingência oficial definida
  const healthMonitor = loadTsModule("src/lib/health-monitor.ts");
  assert.ok(healthMonitor.PAYMENT_OUTAGE_MESSAGE.includes("WhatsApp"));
  assert.ok(healthMonitor.PAYMENT_OUTAGE_MESSAGE.includes("problemas no pagamento"));

  // 2. Rota de confirmação de agendamento rejeita quando todos os pagamentos estão offline
  const confirmRoute = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "api", "booking", "confirm", "route.ts"),
    "utf8"
  );
  assert.ok(
    confirmRoute.includes("PAYMENT_OUTAGE_MESSAGE"),
    "Rota de confirmação deve utilizar PAYMENT_OUTAGE_MESSAGE em caso de queda de meios de pagamento"
  );
  assert.ok(
    confirmRoute.includes("503"),
    "Deve retornar HTTP 503 Service Unavailable quando todos os pagamentos estiverem offline"
  );

  // 3. Página /agendar exibe alerta e botão para WhatsApp
  const agendarPage = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "agendar", "page.tsx"),
    "utf8"
  );
  assert.ok(
    agendarPage.includes("isPaymentUnavailable"),
    "Página de agendamento deve controlar estado de indisponibilidade de pagamento"
  );
  assert.ok(
    agendarPage.includes("Estamos com problemas no pagamento no momento"),
    "Deve exibir título de alerta de manutenção de pagamento no passo 4"
  );
  assert.ok(
    agendarPage.includes("Entre em contato no WhatsApp") || agendarPage.includes("Falar no WhatsApp"),
    "Deve renderizar botão para contato direto via WhatsApp"
  );
  assert.ok(
    agendarPage.includes("allPaymentsOffline"),
    "Deve calcular condição de bloqueio quando serviço for pago e meios estiverem offline"
  );
});

test("4. Módulo de Formulários — Anamnese Fixa, Protegida e Sempre em Primeiro Lugar", () => {
  const formsSystem = loadTsModule("src/lib/forms-system.ts");

  // 1. Constante de identificador do formulário do sistema
  assert.equal(formsSystem.SYSTEM_ANAMNESIS_FORM_ID, "system-anamnesis");

  // 2. Função de identificação de Anamnese do Sistema
  assert.equal(formsSystem.isSystemAnamnesisForm({ id: "system-anamnesis" }), true);
  assert.equal(
    formsSystem.isSystemAnamnesisForm({ id: "cmw123", title: "Ficha de Anamnese Clínica" }),
    true
  );
  assert.equal(
    formsSystem.isSystemAnamnesisForm({ id: "cmw123", title: "Anamnese" }),
    true
  );
  assert.equal(
    formsSystem.isSystemAnamnesisForm({ id: "cmw999", title: "Escala de Depressão" }),
    false
  );

  // 3. Ordenação garantindo Anamnese sempre no índice 0
  const sampleList = [
    { id: "form-1", title: "Escala GAD-7" },
    { id: "form-2", title: "Inventário de Beck" },
    { id: "system-anamnesis", title: "Ficha de Anamnese Clínica" },
    { id: "form-3", title: "Questionário do Sono" },
  ];
  const sorted = formsSystem.sortFormsWithSystemFirst(sampleList);
  assert.equal(sorted[0].id, "system-anamnesis");
  assert.equal(sorted[1].id, "form-1");
  assert.equal(sorted[2].id, "form-2");
  assert.equal(sorted[3].id, "form-3");

  // 4. Perguntas padrão do modelo de anamnese são ricas e clínicas
  assert.ok(formsSystem.DEFAULT_ANAMNESIS_QUESTIONS.length >= 8);
  const queixaQuestion = formsSystem.DEFAULT_ANAMNESIS_QUESTIONS.find((q) =>
    q.label.includes("queixa") || q.label.includes("motivo")
  );
  assert.ok(queixaQuestion, "Deve conter pergunta sobre queixa principal");
  assert.equal(queixaQuestion.isRequired, true);
});

test("5. Proteção de Exclusão da Anamnese nas Rotas de API e Interface", () => {
  // 1. Rota de exclusão /api/admin/forms/[id] bloqueia exclusão da anamnese com HTTP 403
  const formIdRoute = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "api", "admin", "forms", "[id]", "route.ts"),
    "utf8"
  );
  assert.ok(
    formIdRoute.includes("isSystemAnamnesisForm"),
    "Rota deve verificar se formulário é a Anamnese do sistema"
  );
  assert.ok(
    formIdRoute.includes("403"),
    "Deve retornar HTTP 403 Forbidden ao tentar excluir ou arquivar a Anamnese padrão"
  );
  assert.ok(
    formIdRoute.includes("não pode ser excluída nem arquivada"),
    "Mensagem explicativa clara em PT-BR"
  );

  // 2. Rota de listagem /api/admin/forms garante existência e ordenação
  const formsRoute = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "api", "admin", "forms", "route.ts"),
    "utf8"
  );
  assert.ok(
    formsRoute.includes("ensureSystemAnamnesisFormTemplate"),
    "Rota GET deve assegurar existência da Ficha de Anamnese"
  );
  assert.ok(
    formsRoute.includes("sortFormsWithSystemFirst"),
    "Rota GET deve ordenar Anamnese sempre em primeiro"
  );

  // 3. Interface /admin/formularios exibe badge de sistema e desativa botão de lixeira
  const formsUi = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "admin", "formularios", "page.tsx"),
    "utf8"
  );
  assert.ok(
    formsUi.includes("Padrão do Sistema"),
    "Interface deve destacar Anamnese com badge 'Padrão do Sistema'"
  );
  assert.ok(
    formsUi.includes("Bloqueado para exclusão") || formsUi.includes("não pode ser excluído"),
    "Botão de exclusão deve ficar bloqueado com ícone de cadeado"
  );
  assert.ok(
    formsUi.includes("Editar"),
    "Botão de edição deve permanecer disponível para customização pelo profissional"
  );
});

test("6. UI do Monitor de Saúde 12h Integrada ao Painel Admin", () => {
  const cardComponent = fs.readFileSync(
    path.join(process.cwd(), "src", "components", "admin", "health-monitor-card.tsx"),
    "utf8"
  );
  assert.ok(cardComponent.includes("Monitor de Disponibilidade a cada 12 Horas"));
  assert.ok(cardComponent.includes("/api/admin/health-monitor/run"));
  assert.ok(cardComponent.includes("Verificar Agora"));

  const paymentsTab = fs.readFileSync(
    path.join(process.cwd(), "src", "components", "integrations", "payments-tab.tsx"),
    "utf8"
  );
  assert.ok(
    paymentsTab.includes("HealthMonitorCard"),
    "PaymentsTab deve renderizar HealthMonitorCard"
  );

  const configPage = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "admin", "configuracoes", "page.tsx"),
    "utf8"
  );
  assert.ok(
    configPage.includes("HealthMonitorCard"),
    "Página de configurações de vídeo deve renderizar HealthMonitorCard"
  );
});
