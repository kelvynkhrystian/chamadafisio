const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = process.cwd();

test("1. Componente MiniSitePreloader exibe a logo central e o contador no canto com transição em degradê", () => {
  const preloaderPath = path.join(root, "src", "components", "minisite", "site-preloader.tsx");
  assert.ok(fs.existsSync(preloaderPath), "Arquivo src/components/minisite/site-preloader.tsx deve existir");

  const src = fs.readFileSync(preloaderPath, "utf-8");

  assert.ok(src.includes('id="psi-site-preloader"'), "Deve expor container #psi-site-preloader");
  assert.ok(src.includes("durationMs = 2000"), "Duração padrão do carregamento deve ser de 2 segundos (2000ms)");
  assert.match(src, /psi-preloader-logo psi-preloader-content[^>]*>\s*<img\s+src=\{brandLogoUrl\}/);
  assert.ok(src.includes("grid place-items-center"));
  assert.ok(src.includes("Carregando") && src.includes("data-preloader-percent"));
  assert.ok(src.includes("psi-preloader-counter") && src.includes("tabular-nums"));
  assert.ok(src.includes("[0, 170, 340]") && src.includes('className="psi-preloader-wave"'));
  assert.ok(src.includes('className="psi-preloader-track"') && src.includes('scaleX(${progress / 100})'));

  // Evento de conclusão para liberar reprodução de vídeos somente após o carregamento
  assert.ok(
    src.includes('export const PRELOADER_COMPLETE_EVENT = "psi:preloader-complete"'),
    "Preloader deve exportar e disparar PRELOADER_COMPLETE_EVENT após finalizar a abertura"
  );

  // Acessibilidade, noscript, reduced-motion e liberação de interação
  assert.ok(src.includes("<noscript>"), "Deve conter fallback <noscript> para não bloquear sem JavaScript");
  assert.ok(
    src.includes("(prefers-reduced-motion: reduce)"),
    "Deve respeitar prefers-reduced-motion com transição suave reduzida"
  );
  assert.ok(
    src.includes("pointer-events-none") && src.includes('if (phase === "done")'),
    "Deve liberar cliques durante a abertura e desmontar completamente ao concluir"
  );
  assert.ok(
    src.includes("waitForHeroAssets") && src.includes("document.fonts?.ready"),
    "Deve aguardar carregamento de fontes e mídia principal do Hero dentro do teto seguro"
  );
});

test("2. Integração na home (/), coordenação com Hero e travamento de vídeos até o fim do carregamento", () => {
  const pageSrc = fs.readFileSync(path.join(root, "src", "app", "page.tsx"), "utf-8");
  const controllerSrc = fs.readFileSync(
    path.join(root, "src", "components", "minisite", "motion-controller.tsx"),
    "utf-8"
  );
  const playerSrc = fs.readFileSync(
    path.join(root, "src", "components", "minisite", "media-player.tsx"),
    "utf-8"
  );
  const cssSrc = fs.readFileSync(path.join(root, "src", "app", "globals.css"), "utf-8");

  assert.ok(
    pageSrc.includes('import { MiniSitePreloader } from "@/components/minisite/site-preloader"'),
    "page.tsx deve importar MiniSitePreloader"
  );
  assert.ok(
    /<MiniSitePreloader\s+brandLogoUrl=\{clinicLogo\}\s+durationMs=\{2000\}\s+\/>/.test(pageSrc),
    "page.tsx deve passar a logo da clínica e 2000ms ao MiniSitePreloader"
  );

  // Todos os players públicos na home aguardam o preloader antes de iniciar o vídeo
  const waitMatches = pageSrc.match(/waitForPreloader/g) || [];
  assert.ok(
    waitMatches.length >= 4,
    `Todos os MiniSiteMediaPlayer públicos (hero, hero_mobile e about) devem usar waitForPreloader (encontrados: ${waitMatches.length})`
  );

  assert.ok(
    playerSrc.includes("PRELOADER_MEDIA_PLAY_EVENT") &&
      playerSrc.includes("autoPlay={effectiveAutoplay && preloaderReleased}") &&
      playerSrc.includes("v.currentTime = 0"),
    "MiniSiteMediaPlayer deve manter o vídeo pausado durante o carregamento e liberar a reprodução na transição"
  );

  assert.ok(
    controllerSrc.includes("PRELOADER_REVEAL_EVENT") && controllerSrc.includes("paused: shouldWaitForPreloader"),
    "MiniSiteMotionController deve pausar a entrada do Hero até o evento de abertura do preloader"
  );
  assert.ok(
    controllerSrc.includes("preloaderFallbackTimer"),
    "MiniSiteMotionController deve possuir failsafe caso o evento do preloader não dispare"
  );

  assert.match(cssSrc, /\.public-floral-background,\s*\.psi-preloader \{[^}]*--public-floral-surface:/s);
  assert.match(cssSrc, /\.psi-preloader-counter \{[^}]*right:[^}]*bottom:/s);
  assert.ok(cssSrc.includes("@keyframes psiPreloaderWave") && cssSrc.includes("--preloader-wave-radius: 76vmax") && cssSrc.includes("circle at center"));
  assert.ok(cssSrc.includes("backdrop-filter: url(#psi-water-refraction)") && cssSrc.includes("@keyframes psiPreloaderWaterDissolve"));
  assert.ok(cssSrc.includes("@keyframes psiPreloaderFade"));
  assert.match(cssSrc, /@keyframes psiPreloaderLogoFill\s*\{\s*from\s*\{\s*clip-path: polygon\(0 105%/);
  assert.match(cssSrc, /clip-path: polygon\(0 -5%/);
  assert.match(cssSrc, /\.psi-preloader\[data-preloader-state="opening"\]::before \{[^}]*background: var\(--public-floral-surface\)/s);
  assert.ok(pageSrc.includes("MiniSitePreloader"));
});
