const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("1. Mobile Header: Logo ampliada em 1.5x com proporção preservada e hamburguer 28px (-30% de 2x) em alvo >= 44px", () => {
  const headerPath = path.join(process.cwd(), "src", "components", "minisite", "header.tsx");
  const src = fs.readFileSync(headerPath, "utf-8");

  const mobileBlock = src.split('id="hero-header-mobile"')[1].split("CABEÇALHO DESKTOP")[0];
  assert.ok(mobileBlock.includes("h-[21px] sm:h-6 w-auto max-w-[128px] sm:max-w-[158px] object-contain"));
  assert.ok(mobileBlock.includes("w-auto max-w-[98px] object-contain rounded-sm"));
  assert.ok(mobileBlock.includes('useDisplayFallback ? "h-8" : "h-[21px] sm:h-6"'));
  assert.ok(mobileBlock.includes("min-h-[44px] min-w-[44px] flex items-center"));
  assert.ok(mobileBlock.includes("w-11 h-11") && mobileBlock.includes("h-7 w-7"), "Hamburguer mobile deve ter ícone 28px (-30% de 40px) em botão acessível 44x44px");
  assert.equal(mobileBlock.includes("scale("), false, "Não deve escalar por CSS transform");
  assert.equal(mobileBlock.includes("scale-50"), false, "Não deve deixar espaço residual por CSS scale");

  // A logo desktop preserva suas proporções dentro da cápsula.
  const desktopBlock = src.split("CABEÇALHO DESKTOP")[1].split("MENU MÓVEL EXPANSÍVEL")[0];
  assert.ok(desktopBlock.includes("max-w-[min(100%,192px)]") && desktopBlock.includes("object-contain"));
});

test("2. Cabeçalho móvel em cápsula de vidro com painel de fundo sólido ao abrir", () => {
  const headerPath = path.join(process.cwd(), "src", "components", "minisite", "header.tsx");
  const src = fs.readFileSync(headerPath, "utf-8");

  const mobileBlock = src.split('id="hero-header-mobile"')[1].split("CABEÇALHO DESKTOP")[0];
  assert.ok(mobileBlock.includes("isMenuOpen"));
  assert.ok(mobileBlock.includes("rounded-full border") && mobileBlock.includes("supports-[backdrop-filter]:backdrop-blur-xl"));
  assert.ok(mobileBlock.includes("min-h-11") && mobileBlock.includes("py-0.5"), "Barra mobile deve manter o padding compacto e a altura mínima de 44px");
  assert.ok(mobileBlock.includes('rounded-t-2xl rounded-b-none border border-slate-200/90 border-b-slate-100 bg-white'));
  assert.equal(mobileBlock.includes("opacity-0"), false, "Não deve ocultar cabeçalho com opacity: 0");

  // O painel encosta na borda inferior da barra aberta.
  const drawerBlock = src.split('id="mobile-navigation-menu"')[1];
  assert.ok(drawerBlock.includes("absolute top-full"));
});

test("3. CRP no menu móvel, na abertura desktop e no rodapé", () => {
  const pagePath = path.join(process.cwd(), "src", "app", "page.tsx");
  const headerPath = path.join(process.cwd(), "src", "components", "minisite", "header.tsx");
  const src = fs.readFileSync(pagePath, "utf-8");
  const headerSrc = fs.readFileSync(headerPath, "utf-8");
  const globalsCss = fs.readFileSync(path.join(process.cwd(), "src", "app", "globals.css"), "utf-8");

  // page.tsx repassa crpCrm para MiniSiteHeader
  assert.ok(src.includes("crpCrm={crpCrm}"), "HomePage deve enviar crpCrm para MiniSiteHeader");

  // O cabeçalho móvel fechado mostra apenas a logo e o botão de menu.
  const mobileBlock = headerSrc.split('id="hero-header-mobile"')[1].split("CABEÇALHO DESKTOP")[0];
  const logoIdx = mobileBlock.indexOf('id="hero-header-mobile-logo"');
  const toggleIdx = mobileBlock.indexOf('id="hero-header-mobile-toggle"');
  assert.ok(logoIdx > 0 && toggleIdx > logoIdx);
  assert.equal(mobileBlock.includes("crpCrm"), false);
  const drawer = headerSrc.split('id="mobile-navigation-menu"')[1];
  const logoutIndex = drawer.indexOf('aria-label="Sair da conta"');
  const registrationIndex = drawer.indexOf('id="mobile-navigation-crp"');
  assert.ok(logoutIndex >= 0 && registrationIndex > logoutIndex);
  assert.ok(drawer.slice(registrationIndex).includes('${professionalName.trim()} - ${crpCrm}'));
  assert.match(src.split('<footer id="contato"')[1], /\{professionalName\}\{crpCrm && ` • \$\{crpCrm\}`\}/);

  // Top padding mobile mantém o vídeo abaixo do cabeçalho.
  assert.ok(
    src.includes("pt-[calc(3.25rem+4px+env(safe-area-inset-top,0px))] md:pt-24 lg:pt-28"),
    "Hero mobile deve iniciar imediatamente abaixo do cabeçalho"
  );

  // Badge fora do header fica oculta no mobile (evita duplicidade) e preservada em md+/desktop
  assert.ok(src.includes('id="hero-badge-wrapper"'));
  const badgeBlock = src.split('id="hero-badge-wrapper"')[1].split('id="hero-media-container"')[0];
  assert.ok(badgeBlock.includes("hidden md:flex") && badgeBlock.includes("order-1"), "CRP no corpo do Hero deve ocultar-se no mobile e permanecer visível em tablet/desktop");
  assert.equal(badgeBlock.includes("max-md:absolute"), false, "CRP não deve ficar em sobreposição absoluta sobre o topo do vídeo");
  assert.ok(
    (badgeBlock.includes("bg-[var(--button-bg,var(--primary))]") ||
      badgeBlock.includes("bg-[var(--primary)]")) &&
      badgeBlock.includes("text-white")
  );

  // Título #hero-name sem contorno/stroke no mobile e subido próximo à base suavizada do vídeo mobile
  assert.ok(src.includes("-mt-3 sm:-mt-4 lg:mt-0"), "Bloco textual mobile deve subir até próximo à base do vídeo sem afetar desktop");
  assert.equal(src.includes("hero-name-outline"), false, "Nome no Hero não deve possuir classe de contorno .hero-name-outline");
  assert.equal(globalsCss.includes("-webkit-text-stroke"), false, "Contorno -webkit-text-stroke deve estar completamente removido");

  // Altura do vídeo mobile ajustada (-15% sobre fator anterior 1.3915 -> 1.1828) sem afetar desktop
  const mediaPlayerSrc = fs.readFileSync(path.join(process.cwd(), "src", "components", "minisite", "media-player.tsx"), "utf-8");
  assert.ok(mediaPlayerSrc.includes("/ 1.1828") && mediaPlayerSrc.includes("hero-mobile-enlarged-media"), "Vídeo mobile deve aplicar fator acumulado atualizado (1.1828x) preservando proporção sem distorção");
  assert.ok(globalsCss.includes(".hero-mobile-enlarged-media") && globalsCss.includes("--hero-mobile-enlarged-aspect"), "Regra CSS de ampliação deve isolar-se abaixo do breakpoint desktop");

  // Botões da hero e demais ações públicas compartilham a mesma escala responsiva.
  const ctaBlock = src.split('id="hero-cta"')[1].split('id="hero-benefits"')[0];
  assert.match(ctaBlock, /public-action/);
  assert.match(ctaBlock, /bookingCtaClassName/);
  assert.match(src.split("const bookingCtaClassName")[1].split(";")[0], /public-action/);
  assert.match(globalsCss, /--public-action-font-size: 17px/);
  assert.match(globalsCss, /--public-action-font-size: 18px/);
  assert.match(globalsCss, /--public-action-font-size: 14px/);
});
