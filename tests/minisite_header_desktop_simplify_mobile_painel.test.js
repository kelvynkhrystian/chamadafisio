const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("1. Desktop profile pill: contém apenas avatar circular clicável ('Acessar painel') e logout sem nome nem 'Painel' visíveis", () => {
  const headerPath = path.join(process.cwd(), "src", "components", "minisite", "header.tsx");
  const src = fs.readFileSync(headerPath, "utf-8");

  const desktopAuth = src.split('id="hero-header-auth"')[1].split("MENU MÓVEL EXPANSÍVEL")[0];
  const loginStartIndex = desktopAuth.lastIndexOf("<Link");
  const profilePill = desktopAuth.slice(desktopAuth.indexOf('data-testid="minisite-profile-pill"'), loginStartIndex);

  // A conta compartilha a cápsula da navegação
  assert.ok(profilePill.includes("bg-[var(--button-bg,var(--primary))]"));
  assert.ok(profilePill.includes("inline-flex shrink-0 items-center"));

  // Remove primeiro nome e rótulo 'Painel' da versão desktop
  assert.equal(profilePill.includes("{firstName}"), false);
  assert.equal(profilePill.includes("Painel"), false);
  assert.equal(profilePill.includes("ADMIN"), false);

  // Avatar circular clicável com iniciais e tooltip/label acessível 'Acessar painel'
  assert.ok(profilePill.includes('data-testid="minisite-profile-avatar-link"'));
  assert.ok(profilePill.includes('href={dashboardUrl}'));
  assert.ok(profilePill.includes('title="Acessar painel"'));
  assert.ok(profilePill.includes('aria-label="Acessar painel"'));
  assert.ok(profilePill.includes("rounded-full bg-white/20"));
  assert.ok(profilePill.includes("{initials}"));

  // Divisor sutil vertical + botão Sair preservados
  assert.ok(profilePill.includes("h-4 w-px"));
  assert.ok(profilePill.includes('onClick={handleLogout}'));
  assert.ok(profilePill.includes('aria-label="Sair da conta"'));

  // Botão Login deslogado preservado
  const loginBlock = desktopAuth.slice(loginStartIndex);
  assert.ok(
    loginBlock.includes('data-testid="minisite-login-pill"') &&
      loginBlock.includes('href="/login"') &&
      loginBlock.includes("<span>Login</span>")
  );
});

test("2. Mobile drawer: substitui badge 'ADMIN' por ação clicável 'Painel' respeitando papel e tema sem vazar rotas ou papéis", () => {
  const headerPath = path.join(process.cwd(), "src", "components", "minisite", "header.tsx");
  const src = fs.readFileSync(headerPath, "utf-8");

  assert.ok(src.includes('const hasDashboardAccess = user?.role === "ADMIN" || user?.role === "PATIENT";'));
  assert.ok(src.includes('const dashboardUrl = user?.role === "ADMIN" ? "/admin" : "/paciente";'));

  const mobileAuth = src.split("Autenticação no Mobile")[1];
  assert.ok(mobileAuth.includes("{initials}"), "Avatar deve ser preservado no menu mobile");
  assert.ok(mobileAuth.includes("{firstName}"), "Primeiro nome deve ser preservado no menu mobile");
  assert.equal(mobileAuth.includes("ADMIN"), false, "Menu mobile não deve exibir badge 'ADMIN'");
  assert.equal(/PACIENTE/i.test(mobileAuth), false, "Menu mobile não deve exibir badge 'PACIENTE'");

  assert.ok(mobileAuth.includes('data-testid="minisite-mobile-panel-action"'));
  assert.ok(mobileAuth.includes("<LayoutDashboard"));
  assert.ok(mobileAuth.includes("<span>Painel</span>"));
  assert.ok(mobileAuth.includes("bg-[var(--primary)] text-white"), "Destaque 'Painel' deve usar cor do tema var(--primary)");
  assert.ok(mobileAuth.includes('href={dashboardUrl}'), "Link do Painel deve seguir papel autenticado");
  assert.ok(mobileAuth.includes("Sair da conta"), "Botão 'Sair da conta' deve permanecer abaixo do perfil");
});

test("3. Cabeçalho móvel com espaçamento, cápsula de vidro e alinhamento seguro", () => {
  const headerPath = path.join(process.cwd(), "src", "components", "minisite", "header.tsx");
  const src = fs.readFileSync(headerPath, "utf-8");

  const mobileHeader = src.split('id="hero-header-mobile"')[1].split("CABEÇALHO DESKTOP")[0];
  assert.ok(mobileHeader.includes('paddingTop: "calc(0.5rem + env(safe-area-inset-top, 0px))"'), "Safe-area inset deve ser respeitado");
  assert.match(mobileHeader, /\bpy-0\.5\s/, "Barra superior mobile deve manter o padding compacto");
  assert.ok(mobileHeader.includes("flex items-center justify-between"), "Logo e botão do menu devem manter alinhamento vertical centralizado");
  assert.ok(mobileHeader.includes("rounded-full") && mobileHeader.includes("supports-[backdrop-filter]:backdrop-blur-xl"));

  const desktopHeader = src.split("CABEÇALHO DESKTOP")[1].split("MENU MÓVEL EXPANSÍVEL")[0];
  assert.ok(desktopHeader.includes("max-w-[min(100%,192px)]") && desktopHeader.includes("object-contain"));

  // Drawer alinhado à altura efetiva da barra aberta.
  const drawerBlock = src.split('id="mobile-navigation-menu"')[1];
  assert.ok(drawerBlock.includes("absolute top-full"));
});
