"use client";

import { useEffect } from "react";
import { useGSAP } from "@gsap/react";
import {
  gsap,
  ScrollTrigger,
  SplitText,
  TextPlugin,
  isReducedMotion,
  EASINGS,
  createTypewriterTween,
  type TypewriterHandle,
} from "@/lib/animation/gsap";
import {
  PRELOADER_COMPLETE_EVENT,
  PRELOADER_REVEAL_EVENT,
} from "@/components/minisite/site-preloader";

declare global {
  interface Window {
    __psiHeroPendingTimer?: ReturnType<typeof setTimeout>;
  }
}

export function MiniSiteMotionController({ legacyHeroEntrance = true }: { legacyHeroEntrance?: boolean }) {
  useGSAP(() => {
    if (typeof window !== "undefined" && window.__psiHeroPendingTimer) {
      clearTimeout(window.__psiHeroPendingTimer);
      window.__psiHeroPendingTimer = undefined;
    }

    if (typeof window !== "undefined") {
      gsap.registerPlugin(ScrollTrigger, SplitText, TextPlugin);
    }

    const rootEl = typeof document !== "undefined" ? document.documentElement : null;

    // Se o usuário prefere redução de movimento, garante visibilidade imediata e cancela movimentos espaciais
    if (!legacyHeroEntrance || isReducedMotion()) {
      rootEl?.classList.remove("hero-anim-pending");
      return;
    }
    if (!rootEl?.hasAttribute("data-home-preload")) return;

    const isDesktop = typeof window !== "undefined" && window.innerWidth >= 768;
    const isHeroDesktop = typeof window !== "undefined" && window.innerWidth >= 1024;
    const viewportHeight = typeof window !== "undefined" ? window.innerHeight : 900;

    // ============================================================================
    // REFERÊNCIAS E RESERVA DE LAYOUT DO HERO
    // ============================================================================
    const heroNameEl = document.querySelector("#hero-name") as HTMLElement | null;
    const heroTextEl = document.querySelector("#hero-name-text") as HTMLElement | null;
    const heroTitleEl = document.querySelector("#hero-title") as HTMLElement | null;
    const heroTitleTextEl = document.querySelector("#hero-title-text") as HTMLElement | null;
    const heroAccentLineEl = document.querySelector("#hero-accent-line") as HTMLElement | null;
    const heroSubtitleEl = document.querySelector("#hero-subtitle") as HTMLElement | null;
    const heroSubtitleTextEl = document.querySelector("#hero-subtitle-text") as HTMLElement | null;
    const ctaItems = document.querySelectorAll("#hero-cta .hero-cta-item");
    const benefitItems = document.querySelectorAll("#hero-benefits .hero-benefit-item");

    const typewriterEntries: Array<{ handle: TypewriterHandle; target: HTMLElement }> = [];
    let specialtySplit: SplitText | null = null;
    let subtitleSplit: SplitText | null = null;
    let subtitleDone = false;
    let subtitleTargetTl: gsap.core.Timeline | null = null;
    let subtitleInsertPos = 0;

    // Prepara SplitText de Especialidade e Descrição APENAS no Desktop (>= 1024px) preservando animações existentes
    const desktopTitleTarget = heroTitleTextEl || heroTitleEl;
    const desktopSubtitleTarget = heroSubtitleTextEl || heroSubtitleEl;

    if (isHeroDesktop && desktopTitleTarget) {
      specialtySplit = SplitText.create(desktopTitleTarget, {
        type: "words",
        mask: "words",
        wordsClass: "hero-title-word",
        aria: "auto",
      });
      if (specialtySplit.words.length > 0) {
        gsap.set(specialtySplit.words, { y: 18 });
      }
    }

    const createDesktopSpecialtyWordsTween = () => {
      if (specialtySplit && specialtySplit.words.length > 0) {
        return gsap.fromTo(
          specialtySplit.words,
          { y: 18 },
          {
            y: 0,
            duration: 0.5,
            stagger: 0.065,
            ease: "power3.out",
            clearProps: "transform",
            onComplete: () => {
              specialtySplit?.revert();
            },
          }
        );
      }
      if (desktopTitleTarget) {
        return gsap.fromTo(
          desktopTitleTarget,
          { y: 18 },
          {
            y: 0,
            duration: 0.5,
            ease: "power3.out",
            clearProps: "transform",
          }
        );
      }
      return null;
    };

    const mountDesktopSubtitleMaskSplit = (targetTl: gsap.core.Timeline, insertAt: number) => {
      if (!desktopSubtitleTarget) return;
      subtitleTargetTl = targetTl;
      subtitleInsertPos = insertAt;

      subtitleSplit = SplitText.create(desktopSubtitleTarget, {
        type: "lines",
        mask: "lines",
        linesClass: "hero-subtitle-line",
        aria: "auto",
        autoSplit: true,
        onSplit: (self) => {
          if (subtitleDone || self.lines.length === 0) return;

          const tween = gsap.fromTo(
            self.lines,
            { yPercent: 105 },
            {
              yPercent: 0,
              duration: self.lines.length > 1 ? 0.52 : 0.7,
              stagger: { amount: 0.18 },
              ease: "power3.out",
              clearProps: "transform",
              onComplete: () => {
                subtitleDone = true;
                self.revert();
              },
            }
          );

          if (subtitleTargetTl) {
            subtitleTargetTl.add(tween, subtitleInsertPos);
          }
          return tween;
        },
      });
    };

    const appendHeroActions = (timeline: gsap.core.Timeline) => {
      const groups = [
        { items: Array.from(ctaItems), distance: 36 },
        { items: Array.from(benefitItems), distance: 28 },
        { items: gsap.utils.toArray<Element>("#hero-scroll-indicator"), distance: 18 },
      ];

      for (const { items, distance } of groups) {
        if (items.length === 0) continue;
        gsap.set(items, { visibility: "hidden", y: distance });
        timeline.to(items, {
          visibility: "visible",
          y: 0,
          duration: 0.4,
          stagger: 0.4,
          ease: "power3.out",
          clearProps: "visibility,transform",
        });
      }
    };

    // ============================================================================
    // 1. HERO CONTENT ENTRANCE SEQUENCE
    // Desktop: Header -> CRP -> Nome (Typewriter) -> Especialidade (SplitText words) -> Descrição (SplitText lines) -> CTAs -> Benefícios
    // Mobile:  Header -> CRP -> Nome (Typewriter) -> Especialidade (Typewriter) -> Linha decorativa -> Descrição (Typewriter) -> CTAs -> Benefícios
    // ============================================================================
    // REGRA ESTRITA: A mídia do Hero (#hero-media-container, video, canvas, img) NUNCA é animada
    // ou escalada na entrada. Ela é renderizada em 100% do tamanho e opacidade desde o 1º frame.
    const preloaderEl =
      typeof document !== "undefined" ? document.getElementById("psi-site-preloader") : null;
    const preloaderState = preloaderEl?.getAttribute("data-preloader-state");
    const shouldWaitForPreloader = Boolean(
      preloaderState === "loading" || preloaderState === "fading"
    );

    const heroTl = gsap.timeline({
      defaults: { ease: EASINGS.smooth },
      paused: shouldWaitForPreloader,
    });

    // 1 — HEADER (primeiro elemento a entrar, de baixo para cima, sem deslocar o <header> fixo)
    const desktopHeaderTargets = isDesktop
      ? [
          document.querySelector("#hero-header-logo"),
          document.querySelector("#hero-header-pill"),
          document.querySelector("#hero-header-auth"),
        ].filter((el): el is Element => Boolean(el))
      : [];
    const mobileHeaderTargets = !isDesktop
      ? [
          document.querySelector("#hero-header-mobile-logo"),
          document.querySelector("#hero-header-mobile-toggle"),
        ].filter((el): el is Element => Boolean(el))
      : [];

    if (desktopHeaderTargets.length > 0) {
      heroTl.fromTo(
        desktopHeaderTargets,
        { y: 28 },
        {
          y: 0,
          duration: 0.45,
          stagger: 0.04,
          ease: "power3.out",
          clearProps: "transform",
        },
        0
      );
    } else if (mobileHeaderTargets.length > 0) {
      heroTl.fromTo(
        mobileHeaderTargets,
        { y: 18 },
        {
          y: 0,
          duration: 0.42,
          stagger: 0.05,
          ease: "power3.out",
          clearProps: "transform",
        },
        0
      );
    }

    // 2 — BADGE CRP/CRM DO PROFISSIONAL (no mobile já integra o cabeçalho; no tablet/desktop entra após o header)
    if (isDesktop && document.querySelector("#hero-badge")) {
      heroTl.fromTo(
        "#hero-badge",
        { y: 36 },
        {
          y: 0,
          duration: 0.45,
          ease: "power3.out",
          clearProps: "transform",
        },
        desktopHeaderTargets.length > 0 || mobileHeaderTargets.length > 0 ? 0.12 : 0
      );
    }

    let mobileHeroTextTl: gsap.core.Timeline | null = null;
    let mobileVideoCleanup: (() => void) | undefined;
    const deferHeroTextToMobileScroll = !isHeroDesktop && heroNameEl &&
      heroNameEl.getBoundingClientRect().top >= viewportHeight * 0.85;

    if (!isHeroDesktop) {
      // ==========================================================================
      // FLUXO COORDENADO DO HERO MOBILE (3x Typewriter compartilhado + Linha Decorativa)
      // ==========================================================================
      const nameTargetEl = heroTextEl;
      const specialtyTargetEl = heroTitleTextEl || heroTitleEl;
      const subtitleTargetEl = heroSubtitleTextEl || heroSubtitleEl;

      const mobileNameHandle = createTypewriterTween({
        target: nameTargetEl,
        variant: "name",
      });
      const mobileSpecialtyHandle = createTypewriterTween({
        target: specialtyTargetEl,
        variant: "specialty",
      });
      const mobileSubtitleHandle = createTypewriterTween({
        target: subtitleTargetEl,
        variant: "description",
      });

      if (mobileNameHandle.tween && nameTargetEl) {
        typewriterEntries.push({ handle: mobileNameHandle, target: nameTargetEl });
      }
      if (mobileSpecialtyHandle.tween && specialtyTargetEl) {
        typewriterEntries.push({ handle: mobileSpecialtyHandle, target: specialtyTargetEl });
      }
      if (mobileSubtitleHandle.tween && subtitleTargetEl) {
        typewriterEntries.push({ handle: mobileSubtitleHandle, target: subtitleTargetEl });
      }

      if (heroAccentLineEl) {
        gsap.set(heroAccentLineEl, {
          scaleX: 0,
          transformOrigin: "center center",
        });
      }

      const populateMobileHeroSequence = (
        targetTl: gsap.core.Timeline,
        initialOffset: number
      ) => {
        // 3 — NOME PROFISSIONAL (Typewriter via utilitário compartilhado)
        const nameStart = initialOffset;
        if (mobileNameHandle.tween) {
          targetTl.add(mobileNameHandle.tween, nameStart);
        }
        const nameEnd = nameStart + mobileNameHandle.duration;

        // 4 — ESPECIALIDADE (mesmo efeito Typewriter, inicia somente após concluir o nome)
        const specialtyStart = nameEnd;
        if (mobileSpecialtyHandle.tween) {
          targetTl.add(mobileSpecialtyHandle.tween, specialtyStart);
        }
        const specialtyEnd = specialtyStart + mobileSpecialtyHandle.duration;

        // 5 — LINHA DECORATIVA HORIZONTAL (cor primária oficial, aparece suavemente após especialidade)
        const accentStart = specialtyEnd;
        let accentDuration = 0;
        if (heroAccentLineEl) {
          accentDuration = 0.26;
          targetTl.fromTo(
            heroAccentLineEl,
            { scaleX: 0, transformOrigin: "center center" },
            {
              scaleX: 1,
              duration: accentDuration,
              ease: "power2.out",
              immediateRender: false,
              clearProps: "transform",
            },
            accentStart
          );
        }

        // 6 — DESCRIÇÃO (mesmo efeito Typewriter com intervalo mais rápido após especialidade e linha)
        const subtitleStart = accentStart + accentDuration;
        if (mobileSubtitleHandle.tween) {
          targetTl.add(mobileSubtitleHandle.tween, subtitleStart);
        }
        appendHeroActions(targetTl);
      };

      const mobileVideo = Array.from(
        document.querySelectorAll<HTMLVideoElement>("#hero-media-container video[data-hero-autoplay]")
      ).find((video) => video.getClientRects().length > 0);

      if (mobileVideo) {
        const textTimeline = gsap.timeline({ defaults: { ease: EASINGS.smooth }, paused: true });
        mobileHeroTextTl = textTimeline;
        populateMobileHeroSequence(textTimeline, 0.2);

        let textInView = !deferHeroTextToMobileScroll;
        let videoReady = !mobileVideo.paused && mobileVideo.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA;
        let revealed = !shouldWaitForPreloader;
        const startTextWhenReady = () => {
          if (textInView && videoReady && revealed) textTimeline.play();
        };
        const releaseVideoWait = () => {
          videoReady = true;
          startTextWhenReady();
        };
        const onReveal = () => {
          revealed = true;
          startTextWhenReady();
        };
        // Dá tempo ao autoplay após o preloader e libera o texto se a mídia falhar.
        let playbackTimeout: number | undefined;
        const allowPlaybackTime = () => {
          playbackTimeout = window.setTimeout(releaseVideoWait, 1500);
        };
        const failSafe = window.setTimeout(() => {
          revealed = true;
          releaseVideoWait();
        }, 6900);
        const textTrigger = deferHeroTextToMobileScroll
          ? ScrollTrigger.create({
              trigger: heroNameEl,
              start: "top 88%",
              once: true,
              onEnter: () => {
                textInView = true;
                startTextWhenReady();
              },
            })
          : undefined;

        mobileVideo.addEventListener("playing", releaseVideoWait, { once: true });
        mobileVideo.addEventListener("error", releaseVideoWait, { once: true });
        window.addEventListener(PRELOADER_REVEAL_EVENT, onReveal, { once: true });
        if (preloaderEl && preloaderState !== "done") {
          window.addEventListener(PRELOADER_COMPLETE_EVENT, allowPlaybackTime, { once: true });
        } else {
          allowPlaybackTime();
        }
        if (mobileVideo.error) releaseVideoWait();
        startTextWhenReady();
        mobileVideoCleanup = () => {
          mobileVideo.removeEventListener("playing", releaseVideoWait);
          mobileVideo.removeEventListener("error", releaseVideoWait);
          window.removeEventListener(PRELOADER_REVEAL_EVENT, onReveal);
          window.removeEventListener(PRELOADER_COMPLETE_EVENT, allowPlaybackTime);
          window.clearTimeout(playbackTimeout);
          window.clearTimeout(failSafe);
          textTrigger?.kill();
        };
      } else if (deferHeroTextToMobileScroll) {
        mobileHeroTextTl = gsap.timeline({
          defaults: { ease: EASINGS.smooth },
          scrollTrigger: {
            trigger: heroNameEl || "#hero-title-group",
            start: "top 88%",
            once: true,
          },
        });
        populateMobileHeroSequence(mobileHeroTextTl, 0);
      } else {
        populateMobileHeroSequence(heroTl, 0.2);
      }
    } else {
      // ==========================================================================
      // FLUXO PRESERVADO DO HERO DESKTOP (>= 1024px)
      // ==========================================================================
      // 3 — NOME PROFISSIONAL (Typewriter via TextPlugin com cursor piscante e duração adaptada)
      const nameStartTime = 0.24;
      const desktopNameHandle = createTypewriterTween({
        target: heroTextEl,
        variant: "name",
      });
      if (desktopNameHandle.tween && heroTextEl) {
        typewriterEntries.push({ handle: desktopNameHandle, target: heroTextEl });
        heroTl.add(desktopNameHandle.tween, nameStartTime);
      }

      // 4 — ESPECIALIDADE (SplitText palavra por palavra — inicia apenas quando o Typewriter termina)
      const specialtyStartTime = desktopNameHandle.tween
        ? nameStartTime + desktopNameHandle.duration
        : nameStartTime;
      const specialtyTween = createDesktopSpecialtyWordsTween();
      if (specialtyTween) {
        heroTl.add(specialtyTween, specialtyStartTime);
      }

      // 5 — DESCRIÇÃO / SUBTÍTULO DE ACOLHIMENTO (SplitText máscara linha a linha)
      const subtitleStartTime = heroTl.duration();
      if (desktopSubtitleTarget) {
        mountDesktopSubtitleMaskSplit(heroTl, subtitleStartTime);
      }

      appendHeroActions(heroTl);
    }

    // Todos os estados iniciais do Hero já foram preparados — remove bloqueio anti-flash do HTML
    rootEl?.classList.remove("hero-anim-pending");

    // Coordena o início da sequência do Hero com a revelação do preloader (com failsafe garantido)
    let preloaderReleaseCleanup: (() => void) | null = null;
    if (shouldWaitForPreloader && typeof window !== "undefined") {
      let heroStarted = false;
      const startHeroSequence = () => {
        if (heroStarted) return;
        heroStarted = true;
        heroTl.play();
        ScrollTrigger.refresh();
      };

      const onPreloaderReveal = () => {
        startHeroSequence();
      };

      window.addEventListener(PRELOADER_REVEAL_EVENT, onPreloaderReveal, { once: true });
      const preloaderFallbackTimer = window.setTimeout(startHeroSequence, 4200);

      preloaderReleaseCleanup = () => {
        window.removeEventListener(PRELOADER_REVEAL_EVENT, onPreloaderReveal);
        window.clearTimeout(preloaderFallbackTimer);
      };
    }

    // Failsafe após o término previsto da sequência principal: garante visibilidade caso alguma trigger falhe
    const preloaderBufferMs = shouldWaitForPreloader ? 2800 : 0;
    const failSafeDelayMs = Math.max(
      4500 + preloaderBufferMs,
      Math.ceil(Math.max(heroTl.duration(), mobileHeroTextTl?.duration() ?? 0) * 1000) +
        1200 +
        preloaderBufferMs
    );
    const failSafeTimer = setTimeout(() => {
      rootEl?.classList.remove("hero-anim-pending");
      ScrollTrigger.refresh();

      if (heroTl.isActive() || mobileHeroTextTl?.isActive()) return;

      const vhNow = typeof window !== "undefined" ? window.innerHeight : 900;
      typewriterEntries.forEach(({ handle, target }) => {
        const rect = target.getBoundingClientRect();
        if (
          rect.top < vhNow * 0.92 &&
          target.classList.contains("hero-typewriter-primed") &&
          !target.classList.contains("hero-typewriter-typing")
        ) {
          handle.cleanup();
        }
      });

    }, failSafeDelayMs);

    return () => {
      preloaderReleaseCleanup?.();
      mobileVideoCleanup?.();
      clearTimeout(failSafeTimer);
      typewriterEntries.forEach(({ handle }) => handle.cleanup());
      specialtySplit?.revert();
      subtitleSplit?.revert();
      rootEl?.classList.remove("hero-anim-pending");
    };
  }, []);

  useGSAP(() => {
    if (isReducedMotion()) return;

    const isDesktop = window.innerWidth >= 768;
    const isHeroDesktop = window.innerWidth >= 1024;

    // ============================================================================
    // 1.8 TRANSIÇÃO PARALLAX DO HERO NO DESKTOP (GSAP ScrollTrigger independente)
    // ============================================================================
    const mm = gsap.matchMedia();
    mm.add("(min-width: 1024px)", () => {
      if (document.querySelector("#hero-parallax-layer") && document.querySelector("#inicio")) {
        gsap.to("#hero-parallax-layer", {
          scrollTrigger: {
            trigger: "#inicio",
            start: "top top",
            end: "bottom top",
            scrub: 0.6,
            invalidateOnRefresh: true,
          },
          yPercent: 12,
          ease: "none",
        });
      }
    });

    // Cada bloco acompanha a rolagem nos dois sentidos. No mobile, o trilho de Diferenciais
    // se desloca como um conjunto para manter o gesto de deslizar entre os cards.
    const enterOnScroll = (selector: string, movement: gsap.TweenVars, group?: string) => {
      const blocks = gsap.utils.toArray<HTMLElement>(selector);
      if (blocks.length === 0) return;

      const enter = (targets: HTMLElement | HTMLElement[], trigger: Element) => {
        const timeline = gsap.timeline({
          scrollTrigger: {
            trigger,
            start: "top 90%",
            end: "clamp(top 57%)",
            scrub: 0.55,
          },
        });
        timeline.from(targets, {
          duration: 1.16,
          ease: "power2.out",
          ...movement,
        }, 0);

        const elements = Array.isArray(targets) ? targets : [targets];
        const titles = elements.flatMap((target) => Array.from(target.querySelectorAll("[data-reveal-title]")));
        const parts = elements.flatMap((target) => Array.from(target.querySelectorAll("[data-reveal-part]")));
        if (titles.length) {
          timeline.fromTo(titles, { clipPath: "inset(-12% 100% -12% 0)" }, {
            clipPath: "inset(-12% 0% -12% 0)",
            duration: 1.02,
            ease: "power2.inOut",
          }, 0);
        }
        if (parts.length) {
          timeline.from(parts, {
            y: 10,
            duration: 0.96,
            stagger: { amount: 0.2 },
            ease: "power2.out",
          }, 0);
        }
      };

      const groupTrigger = group ? document.querySelector(group) : null;
      if (groupTrigger) {
        enter(blocks, groupTrigger);
      } else {
        blocks.forEach((block) => enter(block, block));
      }
    };

    enterOnScroll("#atendimentos-header", { y: 30 });
    enterOnScroll("#services-list > a", { y: 48, scale: 0.97 });
    enterOnScroll("#atendimentos-cta", { y: 26 });

    enterOnScroll("#sobre-media", { x: isDesktop ? -58 : -18, y: 28 });
    enterOnScroll("#sobre-content", { x: isDesktop ? 44 : 0, y: isDesktop ? 8 : 30 });

    enterOnScroll("#diferenciais-header", { y: 30 });
    if (isHeroDesktop) {
      enterOnScroll(
        "#diferenciais-grid > div:not([data-rail-copy])",
        { y: (index: number) => index % 2 === 0 ? 48 : 30, stagger: 0.07 },
        "#diferenciais-grid"
      );
    } else {
      enterOnScroll("#diferenciais-grid", { y: 46 });
    }

    enterOnScroll("#como-funciona-header", { y: 28 });
    enterOnScroll(
      "#como-funciona-steps > div",
      {
        "--step-scroll-x": isDesktop ? "-24px" : "0px",
        "--step-scroll-y": isDesktop ? "28px" : "40px",
        stagger: 0.07,
      },
      isDesktop ? "#como-funciona-steps" : undefined
    );
    enterOnScroll("#como-funciona-cta", { y: 26 });

    const stepHoverCleanups: Array<() => void> = [];
    if (window.matchMedia("(hover: hover)").matches) {
      document.querySelectorAll("#como-funciona-steps > div").forEach((stepEl) => {
        const iconWrap = stepEl.querySelector(".como-funciona-icon-wrap");
        if (!iconWrap) return;

        const handleMouseEnter = () => {
          gsap.to(iconWrap, { y: -5, duration: 0.25, ease: "power2.out", overwrite: "auto" });
        };
        const handleMouseLeave = () => {
          gsap.to(iconWrap, { y: 0, duration: 0.28, ease: "power2.out", overwrite: "auto", clearProps: "transform" });
        };
        stepEl.addEventListener("mouseenter", handleMouseEnter);
        stepEl.addEventListener("mouseleave", handleMouseLeave);
        stepHoverCleanups.push(() => {
          stepEl.removeEventListener("mouseenter", handleMouseEnter);
          stepEl.removeEventListener("mouseleave", handleMouseLeave);
          gsap.killTweensOf(iconWrap);
          gsap.set(iconWrap, { clearProps: "transform" });
        });
      });
    }

    enterOnScroll("#depoimentos-header", { y: 28 });
    enterOnScroll("#depoimentos-carrossel", { x: isDesktop ? 36 : 0, y: 32 });
    enterOnScroll("#localizacao-header", { y: 28 });
    enterOnScroll("#localizacao-info", { x: isDesktop ? -44 : 0, y: 34 });
    enterOnScroll("#localizacao-map", { x: isDesktop ? 44 : 0, y: 44 });
    enterOnScroll("#cta-final-box", { scale: 0.96, y: 46 });
    enterOnScroll("#contato > div > div", { y: 24 });

    ScrollTrigger.refresh();

    return () => {
      stepHoverCleanups.forEach((cleanup) => cleanup());
      mm.revert();
    };
  }, []);

  // Recálculo ao carregar fontes ou imagens tardias
  useEffect(() => {
    const handleLoad = () => {
      ScrollTrigger.refresh();
    };

    window.addEventListener("load", handleLoad);
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        ScrollTrigger.refresh();
      });
    }

    return () => {
      window.removeEventListener("load", handleLoad);
    };
  }, []);

  return null;
}
