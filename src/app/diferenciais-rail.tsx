"use client";

import { Children, cloneElement, isValidElement, type ReactNode, useLayoutEffect, useRef, useState } from "react";
import styles from "./diferenciais.module.css";

function centerOffset(rail: HTMLElement, card: HTMLElement) {
  return card.offsetLeft - (rail.clientWidth - card.offsetWidth) / 2;
}

export function DiferenciaisRail({ children }: { children: ReactNode }) {
  const railRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const cards = Children.toArray(children).filter(
    isValidElement<{ "data-rail-copy"?: boolean; "aria-hidden"?: true; inert?: boolean }>
  );
  const cardCount = cards.length;
  const copies = cardCount > 1 ? 2 : 0;
  const copyCard = (card: (typeof cards)[number], position: string) =>
    cloneElement(card, { key: `${position}-${card.key}`, "data-rail-copy": true, "aria-hidden": true, inert: true });

  useLayoutEffect(() => {
    const rail = railRef.current;
    if (!rail || copies === 0) return;

    const mobile = window.matchMedia("(width < 64rem)");
    let settleTimer: number | undefined;
    const centerFirstCard = () => {
      const firstCard = rail.children.item(copies);
      if (mobile.matches && firstCard instanceof HTMLElement) {
        rail.scrollLeft = centerOffset(rail, firstCard);
        setActive(0);
      }
    };
    const wrapCopiedCard = () => {
      const firstCard = rail.children.item(copies);
      const nextLoop = rail.children.item(copies + cardCount);
      if (!mobile.matches || !(firstCard instanceof HTMLElement) || !(nextLoop instanceof HTMLElement)) return;

      const start = centerOffset(rail, firstCard);
      const end = centerOffset(rail, nextLoop);
      const period = end - start;
      const position = rail.scrollLeft;
      if (period <= 0) return;
      if (position < start - 2) rail.scrollLeft = position + period;
      else if (position >= end - 2) rail.scrollLeft = position - period;
    };
    const scheduleWrap = () => {
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(wrapCopiedCard, 150);
    };

    centerFirstCard();
    mobile.addEventListener("change", centerFirstCard);
    const supportsScrollEnd = Reflect.has(rail, "onscrollend");
    if (supportsScrollEnd) rail.addEventListener("scrollend", wrapCopiedCard);
    else rail.addEventListener("scroll", scheduleWrap, { passive: true });
    return () => {
      mobile.removeEventListener("change", centerFirstCard);
      if (supportsScrollEnd) rail.removeEventListener("scrollend", wrapCopiedCard);
      else rail.removeEventListener("scroll", scheduleWrap);
      window.clearTimeout(settleTimer);
    };
  }, [cardCount, copies]);

  const updateActive = (rail: HTMLDivElement) => {
    if (copies === 0 || rail.scrollWidth <= rail.clientWidth) return;

    let closestIndex = 0;
    let closestDistance = Infinity;
    Array.from(rail.children).forEach((card, index) => {
      if (!(card instanceof HTMLElement)) return;
      const distance = Math.abs(centerOffset(rail, card) - rail.scrollLeft);
      if (distance < closestDistance) {
        closestIndex = index;
        closestDistance = distance;
      }
    });
    setActive((closestIndex - copies + cardCount) % cardCount);
  };

  const selectCard = (index: number) => {
    const rail = railRef.current;
    const card = rail?.children.item(copies + index);
    if (!rail || !(card instanceof HTMLElement)) return;
    rail.scrollTo({
      left: centerOffset(rail, card),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  };

  return (
    <div>
      <div
        ref={railRef}
        id="diferenciais-grid"
        className={styles.rail}
        role="region"
        aria-labelledby="diferenciais-title"
        tabIndex={0}
        onScroll={(event) => updateActive(event.currentTarget)}
      >
        {copies > 0 && cards.slice(-copies).map((card) => copyCard(card, "before"))}
        {cards}
        {copies > 0 && cards.slice(0, copies).map((card) => copyCard(card, "after"))}
      </div>
      {cardCount > 1 && (
        <div className="-mt-3 flex justify-center lg:hidden" role="group" aria-label="Navegação dos diferenciais">
          {cards.map((card, index) => (
            <button
              key={card.key}
              type="button"
              aria-controls="diferenciais-grid"
              aria-current={index === active ? "true" : undefined}
              aria-label={`Diferencial ${index + 1} de ${cardCount}`}
              onClick={() => selectCard(index)}
              className="grid size-8 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-[var(--primary-text,var(--primary))]"
            >
              <span
                aria-hidden="true"
                className={`size-2.5 rounded-full ${index === active ? "bg-[var(--button-bg,var(--primary))]" : "border border-[var(--primary-text,var(--primary))]"}`}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
