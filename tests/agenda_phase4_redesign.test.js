const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const { NextRequest } = require("next/server");

test("Phase 4 Agenda — 1. Layout Rebrand: Cabeçalho com Mês/Ano, Navegação e Modos de Visão", () => {
  const agendaPath = path.join(process.cwd(), "src", "app", "admin", "agenda", "page.tsx");
  assert.ok(fs.existsSync(agendaPath), "src/app/admin/agenda/page.tsx deve existir");
  const content = fs.readFileSync(agendaPath, "utf-8");

  // Cabeçalho Rebrand-style
  assert.ok(
    content.includes("headerMonthTitle"),
    "Deve conter o título dinâmico com mês e ano no cabeçalho"
  );
  assert.ok(
    content.includes("Semana de"),
    "Deve conter o subtítulo indicando o intervalo da semana ativa"
  );

  // Seletor de visualizações: Dia, Semana, Mês e Lista
  assert.ok(content.includes('"week"'), "Deve conter modo de visualização Semana");
  assert.ok(content.includes('"day"'), "Deve conter modo de visualização Dia");
  assert.ok(content.includes('"list"'), "Deve conter modo de visualização Lista");
  assert.ok(content.includes("Semana"), "Deve renderizar o botão 'Semana'");
  assert.ok(content.includes("Dia"), "Deve renderizar o botão 'Dia'");
  assert.ok(content.includes("Lista"), "Deve renderizar o botão 'Lista'");

  assert.ok(content.includes('value: "month"'), "Deve oferecer modo Mês");
  assert.ok(content.includes('changeAgendaView("day", item.date)'), "Selecionar uma data no mês deve abrir o dia");
  assert.ok(content.includes("aria-expanded={mobileFiltersOpen}"), "Os filtros mobile devem ter um controle de expansão acessível");

  // Navegação de datas
  assert.ok(content.includes("navigatePeriod(-1)"), "Deve permitir navegar ao período anterior");
  assert.ok(content.includes("navigatePeriod(1)"), "Deve permitir navegar ao próximo período");
  assert.ok(content.includes("handleToday"), "Deve conter função de atalho para o dia de hoje");
  assert.ok(content.includes("Hoje"), "Deve conter botão 'Hoje'");

  // Ação primária de novo agendamento
  assert.ok(content.includes("Novo Agendamento"), "Deve conter botão para criar novo agendamento");
});

test("Phase 4 Agenda — 2. Calendário Lateral Interativo e Resumo da Semana", () => {
  const agendaPath = path.join(process.cwd(), "src", "app", "admin", "agenda", "page.tsx");
  const content = fs.readFileSync(agendaPath, "utf-8");

  // Calendário e navegação
  assert.match(content, /<CalendarDays[^>]*\/>\s+Calendário\s+<\/span>/);
  assert.ok(content.includes("WEEKDAY_FULL_NAMES"), "Deve conter nomes completos dos dias da semana em pt-BR");
  assert.ok(content.includes("handleMiniCalPrevMonth"), "Deve permitir retroceder o mês no Mini Calendário");
  assert.ok(content.includes("handleMiniCalNextMonth"), "Deve permitir avançar o mês no Mini Calendário");

  // Iniciais dos dias da semana
  assert.ok(
    content.includes('["D", "S", "T", "Q", "Q", "S", "S"]'),
    "Deve renderizar as iniciais dos dias da semana no mini calendário"
  );

  // Matriz de dias e seleção rápida de data
  assert.ok(content.includes("miniCalDays"), "Deve calcular a grade matricial dos dias do mês");
  assert.ok(
    content.includes("handleSelectMiniCalDay"),
    "Deve conter função para selecionar dia no Mini Calendar e sincronizar a agenda principal"
  );

  // Resumo da Semana (KPIs da grade)
  assert.ok(content.includes("Resumo da Semana"), "Deve conter widget de resumo da semana");
  assert.ok(content.includes("Total de Sessões"), "Deve exibir total de sessões na semana");
  assert.ok(content.includes("Confirmadas"), "Deve exibir total de consultas confirmadas");
  assert.ok(content.includes("Teleconsultas Online"), "Deve exibir métrica de teleconsultas");
  assert.ok(content.includes("Presenciais no Consultório"), "Deve exibir métrica de atendimentos presenciais");
});

test("Calendário retorna somente os dias do intervalo visível com agendamentos válidos, no fuso do consultório", async () => {
  function loadSource(relativePath, dependencies = {}) {
    const filename = path.join(process.cwd(), relativePath);
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
      fileName: filename,
    });
    const exports = {};
    new Function("exports", "require", outputText)(exports, (name) => dependencies[name] ?? require(name));
    return exports;
  }

  let user = null;
  const appointments = [
    ["2026-12-01T02:59:00Z", "CONFIRMED"],
    ["2026-12-03T13:00:00Z", "CONFIRMED"],
    ["2026-12-03T14:00:00Z", "CONFIRMED"],
    ["2026-12-20T13:00:00Z", "CANCELLED"],
    ["2026-12-24T02:30:00Z", "CONFIRMED"],
    ["2027-01-01T03:00:00Z", "CONFIRMED"],
  ];
  let queryCount = 0;
  const { GET } = loadSource("src/app/api/admin/agenda/calendar-days/route.ts", {
    "@/lib/auth": { getSession: async () => user },
    "@/lib/utils": loadSource("src/lib/utils.ts", { "./translations": loadSource("src/lib/translations.ts") }),
    "@/lib/prisma": { prisma: {
      systemSettings: { findUnique: async () => ({ timezone: "America/Sao_Paulo" }) },
      appointment: { findMany: async ({ where, select }) => {
        queryCount++;
        assert.deepStrictEqual(select, { startAt: true });
        assert.deepStrictEqual(where.status, { not: "CANCELLED" });
        assert.strictEqual(where.startAt.gte.toISOString(), "2026-12-01T03:00:00.000Z");
        assert.strictEqual(where.startAt.lt.toISOString(), "2027-01-01T03:00:00.000Z");
        return appointments
          .map(([startAt, status]) => ({ startAt: new Date(startAt), status }))
          .filter(({ startAt, status }) => startAt >= where.startAt.gte && startAt < where.startAt.lt && status !== where.status.not)
          .map(({ startAt }) => ({ startAt }));
      } },
    } },
  });

  const request = new NextRequest("http://localhost/api/admin/agenda/calendar-days?start=2026-12-01&end=2027-01-01");
  assert.strictEqual((await GET(request)).status, 401);
  user = { role: "PATIENT" };
  assert.strictEqual((await GET(request)).status, 403);
  user = { role: "ADMIN" };
  const invalidRange = new NextRequest("http://localhost/api/admin/agenda/calendar-days?start=2026-12-01&end=2027-02-01");
  assert.strictEqual((await GET(invalidRange)).status, 400);
  assert.strictEqual(queryCount, 0);

  const result = await GET(request);
  assert.strictEqual(result.status, 200);
  assert.deepStrictEqual(await result.json(), { days: ["2026-12-03", "2026-12-23"] });
  assert.strictEqual(queryCount, 1);
});

test("Phase 4 Agenda — 3. Modos de Exibição: Semana, Dia e Lista Cronológica", () => {
  const agendaPath = path.join(process.cwd(), "src", "app", "admin", "agenda", "page.tsx");
  const content = fs.readFileSync(agendaPath, "utf-8");

  // Visualização Semana
  assert.ok(
    content.includes('viewMode === "week"'),
    "Deve condicionar a grade semanal quando viewMode === 'week'"
  );
  assert.ok(
    content.includes("weekDays.map"),
    "Deve iterar pelos 7 dias da semana na visualização semanal"
  );

  // Visualização Dia
  assert.ok(
    content.includes('viewMode === "day"'),
    "Deve renderizar visão detalhada do dia quando viewMode === 'day'"
  );
  assert.ok(
    content.includes("Cronograma detalhado de atendimentos do dia"),
    "Deve conter descrição do cronograma diário"
  );

  // Visualização Lista
  assert.ok(
    content.includes('viewMode === "list"') && content.includes("<AppointmentList"),
    "Deve renderizar a lista de agendamentos na visualização Lista"
  );
  const list = fs.readFileSync(path.join(process.cwd(), "src", "components", "admin", "appointment-list.tsx"), "utf-8");
  assert.ok(
    list.includes("Consultas da semana") && list.includes("byDay") && list.includes("aria-expanded"),
    "Deve agrupar as consultas por dia e oferecer detalhes expansíveis"
  );

  // EmptyState compartilhado
  assert.ok(
    content.includes("EmptyState"),
    "Deve utilizar o componente unificado EmptyState para períodos sem agendamentos"
  );
});

test("Phase 4 Agenda — 4. Preservação de Regras Clínicas, Encaixe e Transições de Status", () => {
  const agendaPath = path.join(process.cwd(), "src", "app", "admin", "agenda", "page.tsx");
  const content = fs.readFileSync(agendaPath, "utf-8");

  // Criação atômica de agendamento
  assert.ok(
    content.includes("handleCreateAppointment"),
    "Deve conter handler de submissão do agendamento manual"
  );
  assert.ok(
    content.includes("isAdminOverride"),
    "Deve preservar a flag de Encaixe com override de disponibilidade"
  );
  assert.ok(
    content.includes("isFreeOneOff"),
    "Deve preservar a flag de Cortesia pontual (sessão gratuita)"
  );

  // Modal de Detalhes e Transições de Status
  assert.ok(
    content.includes("handleUpdateStatus"),
    "Deve conter handler de transição de status de atendimento"
  );
  assert.ok(content.includes('"COMPLETED"'), "Deve suportar transição para Realizado (COMPLETED)");
  assert.ok(content.includes('"NO_SHOW"'), "Deve suportar transição para Não Compareceu (NO_SHOW)");
  assert.ok(content.includes("Marcar Falta"), "Deve exibir o botão 'Marcar Falta' no lugar de 'No-Show'");
  assert.ok(!content.includes(">No-Show<") && !content.includes("(No-Show)"), "Não deve manter rótulos em inglês 'No-Show' na interface");
  assert.ok(content.includes('"CANCELLED"'), "Deve suportar transição para Cancelado (CANCELLED)");

  // Sala de Teleconsulta (Jitsi)
  assert.ok(
    content.includes("meetingUrlSnapshot"),
    "Deve verificar e disponibilizar link direto para a sala de teleconsulta"
  );
  assert.ok(
    content.includes("Acessar Sala") || content.includes("Sala Virtual"),
    "Deve fornecer botão de acesso imediato à sala virtual para o profissional"
  );
});

test("Phase 4 Agenda — 5. Tokens de Modo Escuro (Deep Black) e Contraste Acessível", () => {
  const agendaPath = path.join(process.cwd(), "src", "app", "admin", "agenda", "page.tsx");
  const content = fs.readFileSync(agendaPath, "utf-8");

  // Superfícies Deep Black neutras
  assert.ok(content.includes("dark:bg-[#191919]"), "Deve utilizar card Deep Black (#191919)");
  assert.ok(content.includes("dark:border-[#333333]"), "Deve utilizar bordas Deep Black (#333333)");
  assert.ok(content.includes("dark:text-[#F5F5F5]"), "Deve utilizar texto de alto contraste (#F5F5F5)");

  // Invariantes estritas de contraste
  assert.ok(
    content.includes("text-[#171717] dark:text-[#F5F5F5] font-bold") ||
    content.includes("font-bold text-[#171717] dark:text-[#F5F5F5]"),
    "Deve manter string exigida no cabeçalho de dia para compatibilidade com a suite existente"
  );
  assert.ok(
    content.includes("font-bold text-[#171717] dark:text-[#F5F5F5] block text-xs"),
    "Deve manter string exigida no modal de teleconsulta para compatibilidade com a suite existente"
  );
});
