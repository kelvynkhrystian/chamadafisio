"use client";

import React, { useCallback, useEffect, useState } from "react";

export interface MiniSitePreloaderProps {
  /** Nome do profissional exibido no centro da tela */
  brandLabel?: string;
  /** Logo decorativa exibida atrás do nome durante o carregamento */
  brandLogoUrl?: string;
  /** Duração total da fase de carregamento antes da transição (padrão: 2000ms) */
  durationMs?: number;
  /** Teto máximo de espera por mídia/fontes para nunca travar o acesso (padrão: 3200ms) */
  maxWaitMs?: number;
}

type PreloaderPhase = "loading" | "fading" | "opening" | "done";

const CONTENT_FADE_MS = 180;
const NAME_START_MS = 120;
const NAME_LINE_PAUSE_MS = 180;
const NAME_SETTLE_MS = 280;
const NAME_STROKE_MS = 420;
const PRELOADER_TRANSITION_MS = 1730;
const HERO_PLAYBACK_OFFSET_MS = PRELOADER_TRANSITION_MS - 1000;
const HERO_REVEAL_OFFSET_MS = 320;
const REDUCED_MOTION_HOLD_MS = 320;
const REDUCED_MOTION_FADE_MS = 220;

export const PRELOADER_REVEAL_EVENT = "psi:preloader-reveal";
export const PRELOADER_MEDIA_PLAY_EVENT = "psi:preloader-media-play";
export const PRELOADER_COMPLETE_EVENT = "psi:preloader-complete";

function waitForHeroAssets(timeoutMs: number): Promise<void> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.resolve();
  }

  const tasks: Promise<unknown>[] = [];

  if (document.fonts?.ready) {
    tasks.push(document.fonts.ready.catch(() => undefined));
  }

  const heroContainer = document.getElementById("hero-media-container");
  if (heroContainer) {
    const imgs = Array.from(heroContainer.querySelectorAll("img"));
    imgs.forEach((img) => {
      if (img.complete) return;
      const rect = img.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;

      tasks.push(
        new Promise<void>((resolve) => {
          const finish = () => {
            img.removeEventListener("load", finish);
            img.removeEventListener("error", finish);
            resolve();
          };
          img.addEventListener("load", finish, { once: true });
          img.addEventListener("error", finish, { once: true });
        })
      );
    });

    const videos = Array.from(heroContainer.querySelectorAll("video"));
    videos.forEach((video) => {
      if (video.readyState >= 2) return;
      const rect = video.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;

      tasks.push(
        new Promise<void>((resolve) => {
          const finish = () => {
            video.removeEventListener("loadeddata", finish);
            video.removeEventListener("canplay", finish);
            video.removeEventListener("error", finish);
            resolve();
          };
          video.addEventListener("loadeddata", finish, { once: true });
          video.addEventListener("canplay", finish, { once: true });
          video.addEventListener("error", finish, { once: true });
        })
      );
    });
  }

  if (tasks.length === 0) {
    return Promise.resolve();
  }

  return Promise.race([
    Promise.all(tasks).then(() => undefined),
    new Promise<void>((resolve) => {
      window.setTimeout(resolve, timeoutMs);
    }),
  ]);
}

export function MiniSitePreloader({
  brandLabel,
  brandLogoUrl,
  durationMs = 2000,
  maxWaitMs = 3200,
}: MiniSitePreloaderProps) {
  const [phase, setPhase] = useState<PreloaderPhase>("loading");
  const [progress, setProgress] = useState(0);
  const [loadedLogoUrl, setLoadedLogoUrl] = useState<string>();
  const checkLogoLoaded = useCallback((image: HTMLImageElement | null) => {
    if (image?.complete && image.naturalWidth > 0) setLoadedLogoUrl(brandLogoUrl);
  }, [brandLogoUrl]);

  const [firstName, ...remainingNames] = brandLabel?.trim().normalize().split(/\s+/) ?? [];
  const firstLine = Array.from(firstName ?? "");
  const secondLine = Array.from(remainingNames.join(" "));
  const letterCount = firstLine.length + secondLine.length;
  const letterIntervalMs = Math.min(145, 2400 / Math.max(1, letterCount));
  const linePauseMs = secondLine.length ? NAME_LINE_PAUSE_MS : 0;
  const nameReadyMs = NAME_START_MS + (letterCount - 1) * letterIntervalMs + linePauseMs + NAME_STROKE_MS + NAME_SETTLE_MS;
  const holdBeforeFadeMs = Math.max(400, durationMs - CONTENT_FADE_MS, nameReadyMs);


  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;

    const htmlEl = document.documentElement;
    if (!htmlEl.hasAttribute("data-home-preload")) {
      setPhase("done");
      return;
    }

    let cancelled = false;
    let rafId: number | undefined;
    let fadeTimer: number | undefined;
    let openTimer: number | undefined;
    let revealTimer: number | undefined;
    let completeTimer: number | undefined;
    let mediaTimer: number | undefined;
    let doneTimer: number | undefined;

    const prefersReduced = Boolean(
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );

    const bodyEl = document.body;
    const prevHtmlOverflow = htmlEl.style.overflow;
    const prevBodyOverflow = bodyEl.style.overflow;

    const unlockScroll = () => {
      htmlEl.style.overflow = prevHtmlOverflow;
      bodyEl.style.overflow = prevBodyOverflow;
    };

    const dispatchReveal = () => {
      window.dispatchEvent(new CustomEvent(PRELOADER_REVEAL_EVENT));
    };

    const dispatchComplete = () => {
      window.dispatchEvent(new CustomEvent(PRELOADER_COMPLETE_EVENT));
    };

    // Bloqueia rolagem apenas durante o carregamento inicial para uma abertura limpa
    htmlEl.style.overflow = "hidden";
    bodyEl.style.overflow = "hidden";

    if (prefersReduced) {
      setProgress(100);
      openTimer = window.setTimeout(() => {
        if (cancelled) return;
        setPhase("opening");
        unlockScroll();
        dispatchReveal();

        doneTimer = window.setTimeout(() => {
          if (!cancelled) {
            setPhase("done");
            dispatchComplete();
          }
        }, REDUCED_MOTION_FADE_MS);
      }, REDUCED_MOTION_HOLD_MS);

      return () => {
        cancelled = true;
        if (openTimer) window.clearTimeout(openTimer);
        if (doneTimer) window.clearTimeout(doneTimer);
        unlockScroll();
      };
    }

    const startTime = performance.now();

    // Atualiza a contagem até que o carregamento possa ser concluído.
    const tickProgress = (now: number) => {
      if (cancelled) return;
      const elapsed = now - startTime;
      const linear = Math.min(1, Math.max(0, elapsed / holdBeforeFadeMs));
      const eased = 1 - Math.pow(1 - linear, 2.35);
      const nextValue = Math.min(99, Math.round(eased * 99));
      setProgress(nextValue);

      if (linear < 1) {
        rafId = window.requestAnimationFrame(tickProgress);
      }
    };
    rafId = window.requestAnimationFrame(tickProgress);

    const minHoldPromise = new Promise<void>((resolve) => {
      fadeTimer = window.setTimeout(resolve, holdBeforeFadeMs);
    });

    const assetsPromise = waitForHeroAssets(maxWaitMs);

    Promise.all([minHoldPromise, assetsPromise]).then(() => {
      if (cancelled) return;
      if (rafId) window.cancelAnimationFrame(rafId);

      // Mostra 100% antes de iniciar a transição.
      setProgress(100);
      setPhase("fading");

      // Inicia a revelação após a saída do nome e do contador.
      openTimer = window.setTimeout(() => {
        if (cancelled) return;

        window.requestAnimationFrame(() => {
          if (cancelled) return;
          setPhase("opening");

          // Sincroniza os textos da primeira seção com a revelação.
          revealTimer = window.setTimeout(() => {
            if (cancelled) return;
            unlockScroll();
            dispatchReveal();
          }, HERO_REVEAL_OFFSET_MS);

          mediaTimer = window.setTimeout(() => {
            if (cancelled) return;
            window.dispatchEvent(new Event(PRELOADER_MEDIA_PLAY_EVENT));
          }, HERO_PLAYBACK_OFFSET_MS);

          completeTimer = window.setTimeout(() => {
            if (cancelled) return;
            dispatchComplete();
          }, PRELOADER_TRANSITION_MS);

          doneTimer = window.setTimeout(() => {
            if (!cancelled) {
              setPhase("done");
            }
          }, PRELOADER_TRANSITION_MS + 80);
        });
      }, CONTENT_FADE_MS);
    });

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (fadeTimer) window.clearTimeout(fadeTimer);
      if (openTimer) window.clearTimeout(openTimer);
      if (revealTimer) window.clearTimeout(revealTimer);
      if (mediaTimer) window.clearTimeout(mediaTimer);
      if (completeTimer) window.clearTimeout(completeTimer);
      if (doneTimer) window.clearTimeout(doneTimer);
      unlockScroll();
    };
  }, [holdBeforeFadeMs, maxWaitMs]);

  useEffect(() => {
    if (phase === "done") document.documentElement.removeAttribute("data-home-preload");
  }, [phase]);

  if (phase === "done") {
    return null;
  }

  const isOpening = phase === "opening";

  return (
    <>
      <noscript>
        <style>{`#psi-site-preloader { display: none !important; }`}</style>
      </noscript>

      <div
        id="psi-site-preloader"
        data-preloader-state={phase}
        role="status"
        aria-busy={!isOpening}
        aria-hidden={isOpening}
        aria-label="Carregando site"
        className={`psi-preloader fixed inset-0 z-[9999] grid place-items-center overflow-hidden select-none ${isOpening ? "pointer-events-none" : "pointer-events-auto"}`}
        style={{
          "--preloader-hold-time": `${holdBeforeFadeMs}ms`,
          "--preloader-transition-time": `${PRELOADER_TRANSITION_MS}ms`,
        } as React.CSSProperties}
      >
        {isOpening && (
          <>
            <svg width="0" height="0" className="absolute pointer-events-none" aria-hidden="true">
              <defs>
                <filter id="psi-water-refraction" x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
                  <feTurbulence type="fractalNoise" baseFrequency=".013 .020" numOctaves="1" seed="7" result="water" />
                  <feDisplacementMap in="SourceGraphic" in2="water" scale="22" xChannelSelector="R" yChannelSelector="G" />
                </filter>
              </defs>
            </svg>
            {[0, 170, 340].map((delay) => (
              <div
                key={delay}
                className="psi-preloader-wave"
                aria-hidden="true"
                style={{ animationDelay: `${delay}ms` }}
              />
            ))}
          </>
        )}

        {brandLogoUrl && (
          <img
            ref={checkLogoLoaded}
            src={brandLogoUrl}
            alt=""
            className="psi-preloader-logo psi-preloader-content"
            data-logo-ready={loadedLogoUrl === brandLogoUrl}
            onLoad={() => setLoadedLogoUrl(brandLogoUrl)}
            aria-hidden="true"
          />
        )}

        {firstName && (
          <div
            className="psi-preloader-brand psi-preloader-content"
            aria-hidden="true"
            style={{
              "--preloader-name-fit": `${155 / Math.max(firstLine.length, secondLine.length, 1)}vw`,
              "--preloader-stroke-duration": `${NAME_STROKE_MS}ms`,
            } as React.CSSProperties}
          >
            {[firstLine, secondLine].filter((line) => line.length > 0).map((line, lineIndex) => (
              <svg className="psi-preloader-name-line" key={lineIndex}>
                <text x="50%" y=".82em" textAnchor="middle">
                  {line.map((letter, index) => (
                    <tspan
                      key={index}
                      data-preloader-letter
                      style={{
                        animationDelay: `${NAME_START_MS + (index + lineIndex * firstLine.length) * letterIntervalMs + lineIndex * linePauseMs}ms`,
                      }}
                    >
                      {letter}
                    </tspan>
                  ))}
                </text>
              </svg>
            ))}
          </div>
        )}

        <div className="psi-preloader-counter psi-preloader-content" aria-hidden="true">
          <span className="psi-preloader-label">Carregando</span>
          <span data-preloader-percent className="psi-preloader-percent tabular-nums">
            {String(progress).padStart(2, "0")}<span>%</span>
          </span>
        </div>

        <div className="psi-preloader-track" aria-hidden="true">
          <div data-preloader-line style={{ transform: `scaleX(${progress / 100})` }} />
        </div>
      </div>
    </>
  );
}
