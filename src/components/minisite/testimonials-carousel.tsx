"use client";

import { Children, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "pulsoicon-react";

const AUTOPLAY_INTERVAL_MS = 2000;
const actionClass = "grid size-10 shrink-0 place-items-center rounded-full border border-[var(--public-accent-border)] bg-white text-[var(--primary-text,var(--primary))] transition-colors hover:bg-[var(--public-accent-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]";

export function TestimonialsCarousel({ children }: { children: ReactNode }) {
  const slides = Children.toArray(children);
  const count = slides.length;
  const railRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [inView, setInView] = useState(false);
  const [pageVisible, setPageVisible] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail || count < 2) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => setReduceMotion(motion.matches);
    const updateVisibility = () => setPageVisible(!document.hidden);
    const observer = new IntersectionObserver(([entry]) => setInView(entry.intersectionRatio >= 0.45), { threshold: 0.45 });
    updateMotion();
    updateVisibility();
    observer.observe(rail);
    motion.addEventListener("change", updateMotion);
    document.addEventListener("visibilitychange", updateVisibility);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", updateMotion);
      document.removeEventListener("visibilitychange", updateVisibility);
    };
  }, [count]);

  const isPlaying = count > 1 && inView && pageVisible && !reduceMotion && !paused && !hovered;

  useEffect(() => {
    if (!isPlaying) return;

    const timer = window.setTimeout(() => {
      const rail = railRef.current;
      const next = (active + 1) % count;
      if (rail) rail.scrollTo({ left: next * rail.clientWidth, behavior: next === 0 ? "instant" : "smooth" });
    }, AUTOPLAY_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [active, count, isPlaying]);

  function selectSlide(index: number) {
    const rail = railRef.current;
    if (!rail) return;
    const next = (index + count) % count;
    setPaused(true);
    rail.scrollTo({ left: rail.clientWidth * next, behavior: reduceMotion || Math.abs(active - next) > 1 ? "instant" : "smooth" });
  }

  if (count < 2) return <>{children}</>;

  return (
    <div
      role="group"
      aria-roledescription="carrossel"
      aria-labelledby="depoimentos-title"
      onPointerEnter={(event) => { if (event.pointerType === "mouse") setHovered(true); }}
      onPointerLeave={() => setHovered(false)}
      onFocusCapture={(event) => {
        if (!event.target.closest("[data-autoplay-control]")) setPaused(true);
      }}
      className="space-y-4"
    >
      <div
        ref={railRef}
        className="flex snap-x snap-mandatory overflow-x-auto overscroll-inline-contain rounded-3xl [scrollbar-width:none]"
        onTouchStart={() => setPaused(true)}
        onScroll={(event) => {
          const rail = event.currentTarget;
          if (rail.clientWidth) setActive(Math.min(count - 1, Math.max(0, Math.round(rail.scrollLeft / rail.clientWidth))));
        }}
      >
        {slides.map((slide, index) => (
          <div className="flex w-full shrink-0 snap-start snap-always" key={index} aria-hidden={index !== active}>
            {slide}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex gap-1" role="group" aria-label="Selecionar depoimento">
          {slides.map((_, index) => (
            <button
              key={index}
              type="button"
              onClick={() => selectSlide(index)}
              aria-label={`Depoimento ${index + 1} de ${count}`}
              aria-current={index === active ? "true" : undefined}
              className="grid size-7 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
            >
              <span className={`h-2 rounded-full ${index === active ? "w-4 bg-[var(--primary)]" : "w-2 bg-[var(--public-accent-border)]"}`} />
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          {!reduceMotion && (
            <button
              type="button"
              data-autoplay-control
              onClick={() => setPaused((value) => !value)}
              aria-label={paused ? "Retomar reprodução automática" : "Pausar reprodução automática"}
              className={actionClass}
            >
              {paused ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
            </button>
          )}
          <button type="button" onClick={() => selectSlide(active - 1)} aria-label="Depoimento anterior" className={actionClass}>
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => selectSlide(active + 1)} aria-label="Próximo depoimento" className={actionClass}>
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
