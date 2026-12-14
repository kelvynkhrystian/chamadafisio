const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

test("1. Admin Configurações: Aba Perfil isolada para conta/profissional e posicionada antes de Aparência", () => {
  const filePath = path.join(__dirname, "../src/app/admin/configuracoes/page.tsx");
  assert.ok(fs.existsSync(filePath), "A página /admin/configuracoes deve existir");

  const content = fs.readFileSync(filePath, "utf8");

  // A aba 'profile' deve estar presente no estado e tipo
  assert.ok(content.includes('"profile" | "appearance"'), "Aba profile deve constar no tipo de activeTab");

  // Ordem visual das abas: Perfil antes de Aparência
  const profileIndex = content.indexOf('setActiveTab("profile")');
  const appearanceIndex = content.indexOf('setActiveTab("appearance")');
  assert.ok(profileIndex !== -1, "Botão da aba Perfil deve existir");
  assert.ok(appearanceIndex !== -1, "Botão da aba Aparência deve existir");
  assert.ok(profileIndex < appearanceIndex, "A aba Perfil deve ser posicionada ANTES de Aparência");

  // Dados internos do profissional & conta (sem campos públicos do Site)
  assert.ok(content.includes("Dados do Administrador / Profissional"), "Deve conter bloco Dados do Administrador / Profissional");
  assert.ok(content.includes("Nome Completo do Profissional"), "Deve conter campo Nome Completo");
  assert.ok(!content.includes('label="Registro Profissional (CRP / CRM) *"'), "Registro Profissional (CRP/CRM) deve ficar em Admin → Site");
  assert.ok(!content.includes('label="Especialidade / Título Profissional"'), "Especialidade deve ficar em Admin → Site");
  assert.ok(content.includes("WhatsApp / Telefone de Suporte Interno"), "Deve conter campo de suporte interno da conta");
  assert.ok(content.includes("E-mail Administrativo de Acesso"), "Deve conter exibição do e-mail administrativo");
  assert.ok(content.includes("Senha Administrativa de Acesso"), "Deve conter seção para alterar senha administrativa");
  assert.ok(content.includes("Alterar Senha"), "Deve conter botão Alterar Senha");
  assert.ok(content.includes("Autenticação Segura"), "E-mail administrativo deve possuir aviso de autenticação segura");
  assert.ok(content.includes("Versão da Aplicação"), "Deve conter campo Versão da Aplicação");
  assert.ok(content.includes("Metadado do Projeto"), "Versão deve indicar que é metadado do projeto");

  // Campos exclusivos do Site público foram removidos de Configurações → Perfil e Aparência
  assert.ok(!content.includes('label="E-mail Público de Contato"'), "E-mail público do Site deve ficar isolado no menu Site");
  assert.ok(!content.includes('label="Instagram"'), "Instagram do Site deve ficar isolado no menu Site");
  assert.ok(!content.includes("MiniSiteMediaSlotCard"), "Mídias do Hero e Sobre Mim devem ficar isoladas no menu Site");
});

test("2. Normalização de WhatsApp e Utilitários de Telefone", () => {
  const { normalizeWhatsAppNumber, formatPhoneDisplay, buildWhatsAppLink } = require("../src/lib/phone-utils.ts");

  // Celular brasileiro com DDD (11 dígitos) -> prefixa 55
  assert.strictEqual(normalizeWhatsAppNumber("(11) 99123-4567"), "5511991234567");
  assert.strictEqual(normalizeWhatsAppNumber("11991234567"), "5511991234567");

  // Fixo brasileiro com DDD (10 dígitos) -> prefixa 55
  assert.strictEqual(normalizeWhatsAppNumber("(11) 3214-5678"), "551132145678");

  // Já com DDI 55
  assert.strictEqual(normalizeWhatsAppNumber("+55 (11) 99123-4567"), "5511991234567");
  assert.strictEqual(normalizeWhatsAppNumber("5511991234567"), "5511991234567");

  // Número vazio ou nulo
  assert.strictEqual(normalizeWhatsAppNumber(""), "");
  assert.strictEqual(normalizeWhatsAppNumber(null), "");

  // Link wa.me
  const linkWithMsg = buildWhatsAppLink("11991234567", "Olá suporte!");
  assert.ok(linkWithMsg.includes("https://wa.me/5511991234567"));
  assert.ok(linkWithMsg.includes("text=Ol%C3%A1%20suporte!"));

  const linkNoMsg = buildWhatsAppLink("11991234567");
  assert.strictEqual(linkNoMsg, "https://wa.me/5511991234567");
});

test("3. Backend API de Perfil Centralizado (/api/admin/profile)", () => {
  const routePath = path.join(__dirname, "../src/app/api/admin/profile/route.ts");
  assert.ok(fs.existsSync(routePath), "A rota /api/admin/profile deve existir");

  const content = fs.readFileSync(routePath, "utf8");

  assert.ok(content.includes("requireAdmin"), "Rota deve exigir autenticação de administrador");
  assert.ok(content.includes("profileSettingsSchema"), "Rota deve validar payload com Zod");
  assert.ok(content.includes("normalizeWhatsAppNumber"), "Rota deve normalizar número de WhatsApp");
  assert.ok(content.includes("prisma.siteSettings.upsert"), "Rota deve atualizar SiteSettings");
  assert.ok(content.includes("prisma.professionalProfile.upsert"), "Rota deve atualizar ProfessionalProfile");
  assert.ok(content.includes("packageJson.version"), "Rota deve ler versão da aplicação dos metadados");

  // O e-mail e senha de login nunca devem ser alterados silenciosamente
  assert.ok(!content.includes("passwordHash"), "Rota não pode modificar o hash de senha do admin");
  assert.ok(!content.includes("adminAccount.update({ data: { email"), "Rota não pode alterar o email de login do admin");
});

test("4. Site Admin: Isolamento completo de identidade pública, contatos públicos, redes sociais e mídias", () => {
  const filePath = path.join(__dirname, "../src/app/admin/minisite/page.tsx");
  const content = fs.readFileSync(filePath, "utf8");

  // Campos públicos do Site editáveis diretamente no módulo Site
  assert.ok(content.includes('label="Nome do Consultório / Site *"'), "Deve permitir editar Nome do Consultório / Site");
  assert.ok(content.includes('label="Nome Público de Exibição no Site"'), "Deve permitir editar Nome Público de Exibição no Site");
  assert.ok(content.includes('label="Especialidade / Título Profissional *"'), "Deve permitir editar Especialidade / Título Profissional no Site");
  assert.ok(content.includes('label="Registro Profissional (CRP / CRM) *"'), "Deve permitir editar Registro Profissional (CRP / CRM) no Site");
  assert.ok(content.includes('label="WhatsApp Público do Site (com DDD)"'), "Deve permitir editar WhatsApp público do Site");
  assert.ok(content.includes('label="Telefone Comercial"'), "Deve permitir editar Telefone Comercial do Site");
  assert.ok(content.includes('label="E-mail Público do Site"'), "Deve permitir editar E-mail público do Site separado do login");
  assert.ok(content.includes('label="Instagram"'), "Deve permitir editar Instagram diretamente no Site");

  // Mídias e animações integradas às respectivas abas do Site
  assert.ok(content.includes('title="Hero — Desktop"'), "Hero Desktop deve estar na aba 1 do Site");
  assert.ok(content.includes('title="Hero — Mobile"'), "Hero Mobile deve estar na aba 1 do Site");
  assert.ok(content.includes('title="Sobre Mim"'), "Mídia Sobre Mim deve estar na aba 3 do Site");

  // Conteúdos específicos do Site preservados
  assert.ok(content.includes("Biografia / Abordagem Terapêutica"), "Deve manter Biografia específica do Site");
  assert.ok(content.includes("Mensagem Padrão de Início de Conversa"), "Deve manter mensagem de WhatsApp do Site");
  assert.ok(content.includes("Botão Flutuante Ativo"), "Deve manter toggle de Botão Flutuante");
  assert.ok(content.includes("whatsappChatUrlPreview"), "Deve manter prévia funcional do WhatsApp");
});

test("5. Suporte via WhatsApp na Área do Paciente", () => {
  // 1. Rota de API
  const routePath = path.join(__dirname, "../src/app/api/patient/support/route.ts");
  assert.ok(fs.existsSync(routePath), "A rota /api/patient/support deve existir");

  const routeContent = fs.readFileSync(routePath, "utf8");
  assert.ok(routeContent.includes("requirePatient"), "Rota de suporte deve ser restrita ao paciente");
  assert.ok(routeContent.includes("buildWhatsAppLink"), "Rota deve utilizar utilitário de link do WhatsApp");
  assert.ok(
    routeContent.includes("Olá! Estou acessando o Portal do Paciente e gostaria de falar com o suporte"),
    "Deve conter a mensagem padrão de suporte especificada"
  );
  assert.ok(!routeContent.includes("cpf"), "Não pode expor CPF do paciente");
  assert.ok(!routeContent.includes("clinicalRecord"), "Não pode expor prontuários clínicos");

  // 2. Layout do Paciente
  const layoutPath = path.join(__dirname, "../src/app/paciente/layout.tsx");
  const layoutContent = fs.readFileSync(layoutPath, "utf8");

  assert.ok(layoutContent.includes("/api/patient/support"), "Layout deve consumir API de suporte");
  assert.ok(layoutContent.includes("WhatsAppIcon") || layoutContent.includes("MessageCircle"), "Layout deve exibir ícone de WhatsApp/MessageCircle");
  assert.ok(layoutContent.includes("Suporte"), "Layout deve exibir ação nomeada 'Suporte'");
  assert.ok(layoutContent.includes('target="_blank"'), "Ação deve abrir em nova aba");
});

test("6. MiniSite: Padronização idêntica dos botões flutuantes (52x52px)", () => {
  const filePath = path.join(__dirname, "../src/components/minisite/floating-controls.tsx");
  assert.ok(fs.existsSync(filePath), "Componente MiniSiteFloatingControls deve existir");

  const content = fs.readFileSync(filePath, "utf8");

  // Dimensões idênticas: 52px de largura e altura, borda 50%
  assert.ok(content.includes("w-[52px] h-[52px] rounded-full"), "Deve usar w-[52px] h-[52px] rounded-full para ambos os botões");

  // Ícones padronizados em 24px (h-6 w-6)
  assert.ok(content.includes("h-6 w-6"), "Ícones devem ter tamanho 24px (h-6 w-6)");

  // Espaçamento de ~12px (gap-3) e ordem vertical
  assert.ok(content.includes("gap-3"), "Espaçamento vertical deve ser ~12px (gap-3)");

  // Botão voltar ao topo
  assert.ok(content.includes("scrollToTop"), "Deve conter função scrollToTop");
  assert.ok(content.includes("window.innerHeight"), "Deve aparecer após rolagem equivalente a viewport");
  assert.ok(content.includes("motion-reduce:transition-none"), "Deve respeitar prefers-reduced-motion");
});

test("7. MiniSite Público: Priorização de Nome de Exibição e Consumo Centralizado", () => {
  const pagePath = path.join(__dirname, "../src/app/page.tsx");
  const content = fs.readFileSync(pagePath, "utf8");

  assert.ok(
    content.includes("profile?.displayName?.trim() || profile?.fullName?.trim()"),
    "Deve priorizar displayName com fallback para fullName"
  );
  assert.ok(content.includes("site?.clinicName"), "Deve consumir clinicName de siteSettings");
});
