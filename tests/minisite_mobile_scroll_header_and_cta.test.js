const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("1. O cabeçalho móvel mantém o efeito de vidro no topo e ao rolar", () => {
  const headerPath = path.join(process.cwd(), "src", "components", "minisite", "header.tsx");
  const src = fs.readFileSync(headerPath, "utf-8");

  // Detecção eficiente com listener passivo e cleanup garantido
  assert.ok(src.includes('window.addEventListener("scroll", handleScroll, { passive: true })'));
  assert.ok(src.includes('window.removeEventListener("scroll", handleScroll)'));

  const mobileContainer = src.split('id="hero-header-mobile"')[1].split('id="hero-header-mobile-bar"')[0];
  assert.ok(mobileContainer.includes("bg-transparent"));
  assert.doesNotMatch(mobileContainer, /bg-white|bg-\[#FFFFFF\]/);

  const mobileBar = src.split('id="hero-header-mobile-bar"')[1].split("LADO ESQUERDO")[0];
  assert.ok(mobileBar.includes("supports-[backdrop-filter]:backdrop-blur-xl"));
  assert.ok(mobileBar.includes("supports-[backdrop-filter]:bg-white/60"));
  assert.ok(mobileBar.includes("supports-[backdrop-filter]:bg-white/75"));
  assert.ok(mobileBar.includes("duration-[250ms]"));

  const desktop = src.split('id="hero-header-desktop"')[1].split('id="hero-header-logo"')[0];
  assert.ok(desktop.includes("bg-[var(--public-accent-soft)]/55") && desktop.includes("bg-[var(--public-accent-soft)]/75"));
  assert.ok(desktop.includes("backdrop-blur-md"));
  const headerTag = src.match(/<header[\s\S]*?>/)[0];
  assert.ok(headerTag.includes("bg-transparent"));
});

test("2. CTA Final Mobile vs Desktop: textos simplificados apenas no mobile preservando integralmente o desktop", () => {
  const pagePath = path.join(process.cwd(), "src", "app", "page.tsx");
  const pageSrc = fs.readFileSync(pagePath, "utf-8");

  const ctaStart = pageSrc.indexOf('id="cta-final"');
  const ctaEnd = pageSrc.indexOf("</section>", ctaStart);
  assert.ok(ctaStart > -1 && ctaEnd > ctaStart);
  const ctaBlock = pageSrc.slice(ctaStart, ctaEnd);

  // Textos exatos Mobile-only (md:hidden)
  assert.ok(ctaBlock.includes('<span className="md:hidden">Agende sua consulta!</span>'));
  assert.ok(ctaBlock.includes('<span className="md:hidden">Bem-estar e independência emocional.</span>'));
  assert.ok(ctaBlock.includes('<span className="md:hidden">Agenda agora pelo app!</span>'));

  // Textos Desktop originais preservados (hidden md:inline)
  assert.ok(ctaBlock.includes('<span className="hidden md:inline">Agende sua consulta agora</span>'));
  assert.ok(ctaBlock.includes('<span className="hidden md:inline">Dê o primeiro passo para o seu bem-estar emocional.</span>'));
  assert.ok(ctaBlock.includes('<span className="hidden md:inline">Agendar agora sua consulta pelo app</span>'));

  // Layout vertical no mobile e horizontal preservado no desktop
  assert.ok(ctaBlock.includes("flex flex-col md:flex-row items-center"));
  assert.ok(ctaBlock.includes('href="/agendar"') && ctaBlock.includes("<ArrowRight"));
  assert.ok(ctaBlock.includes("bg-white text-[var(--button-outline-fg,var(--button-bg,var(--primary)))]"));
});
