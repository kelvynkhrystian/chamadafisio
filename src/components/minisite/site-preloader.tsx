"use client";

import React, { useEffect, useState } from "react";

export interface MiniSitePreloaderProps {
  /** Logo exibida no centro da tela durante o carregamento */
  brandLogoUrl: string;
  /** Duração total da fase de carregamento antes da transição (padrão: 2000ms) */
  durationMs?: number;
  /** Teto máximo de espera por mídia/fontes para nunca travar o acesso (padrão: 3200ms) */
  maxWaitMs?: number;
}

type PreloaderPhase = "loading" | "fading" | "opening" | "done";

const CONTENT_FADE_MS = 180;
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
  brandLogoUrl,
  durationMs = 2000,
  maxWaitMs = 3200,
}: MiniSitePreloaderProps) {
  const [phase, setPhase] = useState<PreloaderPhase>("loading");
  const [progress, setProgress] = useState(0);
  const holdBeforeFadeMs = Math.max(400, durationMs - CONTENT_FADE_MS);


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

      // Inicia a revelação após a saída da logo e do contador.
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

        <div className="psi-preloader-logo psi-preloader-content" aria-hidden="true">
          <img
            src={brandLogoUrl}
            alt=""
            fetchPriority="high"
            className="psi-preloader-logo-fill"
          />
        </div>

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
