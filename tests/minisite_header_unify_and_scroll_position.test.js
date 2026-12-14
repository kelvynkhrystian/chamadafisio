const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("1. Cabeçalho desktop reúne a navegação e a conta em uma cápsula", () => {
  const src = fs.readFileSync(path.join(process.cwd(), "src", "components", "minisite", "header.tsx"), "utf-8");
  const desktop = src.split('id="hero-header-desktop"')[1].split("MENU MÓVEL EXPANSÍVEL")[0];
  const surface = desktop.split('id="hero-header-logo"')[0];
  assert.ok(surface.includes("rounded-full") && surface.includes("backdrop-blur-md"));
  assert.ok(desktop.indexOf('id="hero-header-logo"') < desktop.indexOf('id="hero-header-pill"'));
  assert.ok(desktop.indexOf('id="hero-header-pill"') < desktop.indexOf('id="hero-header-auth"'));
});

test("2. Cabeçalho autenticado: Desktop simplificado (avatar + logout) e mobile substitui 'ADMIN' por 'Painel' conforme papel", () => {
  const headerPath = path.join(process.cwd(), "src", "components", "minisite", "header.tsx");
  const src = fs.readFileSync(headerPath, "utf-8");

  assert.ok(src.includes("LayoutDashboard"), "Deve importar o ícone LayoutDashboard do Lucide");
  assert.ok(src.includes('user?.role === "ADMIN" ? "/admin" : "/paciente"'));

  const desktopAuth = src.split('id="hero-header-auth"')[1].split("MENU MÓVEL EXPANSÍVEL")[0];
  assert.equal(desktopAuth.includes("ADMIN"), false, "Rótulo 'ADMIN' não deve aparecer no cabeçalho desktop autenticado");
  assert.equal(desktopAuth.includes("Painel"), false, "Rótulo visível 'Painel' deve ser removido do cabeçalho desktop");
  assert.equal(desktopAuth.includes("{firstName}"), false, "Primeiro nome visível deve ser removido do cabeçalho desktop");
  assert.equal(desktopAuth.includes("minisite-profile-admin-badge"), false);

  // Avatar circular clicável com rótulo acessível e botão de sair separado na mesma pílula
  const pillPart = desktopAuth.split('data-testid="minisite-profile-pill"')[1].split('data-testid="minisite-login-pill"')[0];
  assert.ok(pillPart.includes('data-testid="minisite-profile-avatar-link"'));
  assert.ok(pillPart.includes('title="Acessar painel"') && pillPart.includes('aria-label="Acessar painel"'));
  assert.ok(pillPart.indexOf("{initials}") < pillPart.indexOf("</Link>"), "Avatar com iniciais deve estar no link do painel");
  assert.ok(pillPart.indexOf("</Link>") < pillPart.indexOf("onClick={handleLogout}"), "Botão de sair deve permanecer separado do link do avatar");

  // No drawer mobile, ADMIN é substituído por ação clicável 'Painel' usando var(--primary)
  const mobileAuth = src.split("Autenticação no Mobile")[1];
  assert.equal(mobileAuth.includes(">ADMIN<"), false, "Drawer mobile não deve mais exibir selo 'ADMIN'");
  assert.ok(mobileAuth.includes('data-testid="minisite-mobile-panel-action"'));
  assert.ok(mobileAuth.includes("<LayoutDashboard"));
  assert.ok(mobileAuth.includes("<span>Painel</span>"));
  assert.ok(mobileAuth.includes("bg-[var(--primary)] text-white"), "Destaque 'Painel' mobile deve seguir cor oficial do tema");
});

test("3. Menu desktop simplificado e cabeçalho mobile preservados", () => {
  const headerPath = path.join(process.cwd(), "src", "components", "minisite", "header.tsx");
  const src = fs.readFileSync(headerPath, "utf-8");

  assert.ok(src.includes("desktopNavItems.map"));
  assert.match(src, /\{!isInnerPage && \(\s*<nav\s+id="hero-header-pill"/);
  assert.match(src, /isInnerPage\s*\? "grid-cols-\[1fr_auto_1fr\]"/);
  assert.ok(src.includes("const sectionHref"));

  // Layout mobile permanece independente do cabeçalho desktop
  assert.ok(src.includes('id="hero-header-mobile"'), "Cabeçalho mobile deve manter identificador dedicado");
  assert.ok(src.includes('id="mobile-navigation-menu"'), "Drawer mobile deve ser preservado");
});

test("4. Scroll indicator: Posicionado no centro vertical à direita (~50% do Hero), animado e com cor dinâmica do tema", () => {
  const pagePath = path.join(process.cwd(), "src", "app", "page.tsx");
  const indicatorPath = path.join(process.cwd(), "src", "components", "minisite", "hero-scroll-indicator.tsx");
  const controlsPath = path.join(process.cwd(), "src", "components", "minisite", "floating-controls.tsx");

  const pageSrc = fs.readFileSync(pagePath, "utf-8");
  const indicatorSrc = fs.readFileSync(indicatorPath, "utf-8");
  const controlsSrc = fs.readFileSync(controlsPath, "utf-8");

  // Posicionamento fora de #hero-scroll-indicator para não conflitar com a timeline GSAP
  assert.ok(
    pageSrc.includes('id="hero-scroll-indicator-position"') &&
      pageSrc.includes("hidden lg:flex absolute top-1/2 -translate-y-1/2 right-6 xl:right-8 z-20 w-[52px]"),
    "Indicador deve usar container posicionador em 50% da altura (top-1/2 -translate-y-1/2) na lateral direita do Hero"
  );
  assert.equal(pageSrc.includes("bottom-40"), false, "Posição inferior antiga (bottom-40) não deve mais existir");

  // WhatsApp permanece intacto no canto inferior direito
  assert.ok(controlsSrc.includes("fixed bottom-5 right-4 sm:bottom-6 sm:right-6 z-50"));

  // Sem card, sem legenda visível, sem sombra desnecessária e cor oficial var(--primary) sobre SVG nativo
  assert.equal(indicatorSrc.includes("drop-shadow-"), false, "Indicador não deve adicionar sombra extra ao redor do SVG");
  assert.equal(indicatorSrc.includes("Role para baixo"), false);
  assert.ok(indicatorSrc.includes('backgroundColor: "var(--primary)"'));
  assert.ok(indicatorSrc.includes('url("/minisite/scroll-down.svg")'));
  assert.ok(indicatorSrc.includes('aria-label="Rolar para a próxima seção"'));
});
