const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("1. Inativação e Exclusão de Paciente — Rotas de API e Regras de Negócio", () => {
  const patientRoute = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "api", "patients", "[id]", "route.ts"),
    "utf8"
  );

  // Ação INACTIVATE / ARCHIVE
  assert.ok(
    patientRoute.includes("INACTIVATE") || patientRoute.includes("ARCHIVE"),
    "Deve suportar inativação / arquivamento de conta"
  );
  assert.ok(
    patientRoute.includes("isActive: false"),
    "Inativação deve alterar isActive para false"
  );
  assert.ok(
    patientRoute.includes("tx.session.deleteMany"),
    "Inativação deve revogar sessões ativas do paciente"
  );

  // Ação RESTORE / ACTIVATE
  assert.ok(
    patientRoute.includes("RESTORE") || patientRoute.includes("ACTIVATE"),
    "Deve suportar restauração / reativação de conta"
  );
  assert.ok(
    patientRoute.includes("isActive: true"),
    "Reativação deve alterar isActive para true"
  );

  // Ação PERMANENT / DELETE (Exclusão total autorizada pelo psicólogo)
  assert.ok(
    patientRoute.includes("PATIENT_PERMANENTLY_DELETED"),
    "Deve registrar auditoria específica de exclusão permanente"
  );
  assert.ok(
    patientRoute.includes("clinicalRecordRevision.deleteMany"),
    "Exclusão permanente deve limpar revisões de prontuário em cascata"
  );
  assert.ok(
    patientRoute.includes("payment.deleteMany"),
    "Exclusão permanente deve limpar pagamentos em cascata"
  );
  assert.ok(
    patientRoute.includes("appointment.deleteMany"),
    "Exclusão permanente deve limpar agendamentos em cascata"
  );
});

test("2. Bloqueio de Login para Paciente Inativo", () => {
  const loginRoute = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "api", "auth", "login", "route.ts"),
    "utf8"
  );

  assert.ok(
    loginRoute.includes("!patient.isActive"),
    "Rota de login deve verificar isActive do paciente"
  );
  assert.ok(
    loginRoute.includes("Conta inativa"),
    "Deve retornar mensagem clara informando que a conta está inativa"
  );
});

test("3. Interface de Gerenciamento de Conta do Paciente (Inativar vs Apagar)", () => {
  const patientDetailUi = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "admin", "pacientes", "[id]", "page.tsx"),
    "utf8"
  );
  assert.ok(
    patientDetailUi.includes("Deixar Conta Inativa"),
    "Tela de detalhes deve exibir opção de Deixar Conta Inativa"
  );
  assert.ok(
    patientDetailUi.includes("Apagar Definitivamente a Conta"),
    "Tela de detalhes deve exibir opção de Apagar Definitivamente"
  );
  assert.ok(
    patientDetailUi.includes("APAGAR") || patientDetailUi.includes("EXCLUIR"),
    "Deve exigir confirmação textual para apagar definitivamente"
  );

  const patientsListUi = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "admin", "pacientes", "page.tsx"),
    "utf8"
  );
  assert.ok(
    patientsListUi.includes("Deixar Conta Inativa"),
    "Listagem de pacientes deve exibir opção de Deixar Conta Inativa"
  );
  assert.ok(
    patientsListUi.includes("Apagar Definitivamente a Conta"),
    "Listagem de pacientes deve exibir opção de Apagar Definitivamente"
  );
});

test("4. Política de Privacidade e LGPD — Detalhamento Completo e Blindagem contra Processos", () => {
  const defaults = fs.readFileSync(
    path.join(process.cwd(), "src", "lib", "information-pages-defaults.ts"),
    "utf8"
  );

  // A. Categorias Exaustivas de Dados Coletados
  assert.ok(defaults.includes("Dados Cadastrais e de Identificação Civil"));
  assert.ok(defaults.includes("Dados de Menores de Idade e Responsáveis Legais"));
  assert.ok(defaults.includes("Dados Sensíveis de Saúde Mental, Anamnese e Prontuário Clínico"));
  assert.ok(defaults.includes("Dados Financeiros, Transações e Faturamento"));
  assert.ok(defaults.includes("Dados de Conexão, Teleconsulta e Logs Técnicos"));
  assert.ok(defaults.includes("Documentos, Laudos e Arquivos Clínicos Compartilhados"));

  // B. Declaração Expressa de NÃO armazenamento de dados de cartão (PCI-DSS)
  assert.ok(
    defaults.includes("não coleta nem armazena números de cartão de crédito") ||
    defaults.includes("não armazena números de cartão"),
    "Deve declarar expressamente que não armazena dados de cartão de crédito"
  );
  assert.ok(defaults.includes("PCI-DSS"));

  // C. Prazos de Retenção Rigorosos
  assert.ok(
    defaults.includes("20 (vinte) anos") || defaults.includes("20 anos"),
    "Deve especificar a guarda de 20 anos do prontuário (CFM 1.821/2007 e CFP)"
  );
  assert.ok(
    defaults.includes("6 (seis) meses") || defaults.includes("6 meses"),
    "Deve especificar guarda de logs de IP por 6 meses (Marco Civil)"
  );
  assert.ok(
    defaults.includes("5 (cinco) anos") || defaults.includes("5 anos"),
    "Deve especificar guarda de documentos fiscais por 5 anos"
  );
  assert.ok(
    defaults.includes("15 minutos"),
    "Deve especificar expiração de pré-reservas em 15 minutos"
  );

  // D. Subprocessadores e Operadores Homologados
  assert.ok(defaults.includes("Mercado Pago"));
  assert.ok(defaults.includes("Google Meet") || defaults.includes("Jitsi Meet"));
  assert.ok(defaults.includes("WhatsApp"));

  // E. Bases Legais
  assert.ok(defaults.includes("Tutela da Saúde"));
  assert.ok(defaults.includes("Art. 11"));
  assert.ok(defaults.includes("Art. 7º"));
  assert.ok(defaults.includes("Marco Civil da Internet"));
  assert.ok(defaults.includes("Estatuto da Criança e do Adolescente"));
});
