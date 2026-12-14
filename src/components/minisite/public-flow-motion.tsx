"use client";

import { useEffect, useRef } from "react";

const revealTargets = [
  "[data-flow-reveal]",
  "h1",
  "main h2",
  "main form > div",
  "main form > button",
  "[data-legal-contents] > :is(h2, h3, p, ul, ol)",
  "footer > div",
].join(", ");

const bookingSlide = ":active-view-transition-type(booking-forward)";

export function PublicFlowMotion() {
  const anchorRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const scope = anchorRef.current?.parentElement;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!scope || typeof IntersectionObserver === "undefined") return;

    const observed = new WeakSet<Element>();
    const animations = new Map<Element, Animation>();
    const supportsBookingSlide = CSS.supports(`selector(${bookingSlide})`);
    const observer = new IntersectionObserver((entries) => {
      const isBookingSlide = supportsBookingSlide && document.documentElement.matches(bookingSlide);
      entries.filter((entry) => entry.isIntersecting).forEach(({ target }, index) => {
        observer.unobserve(target);
        if (isBookingSlide || reducedMotion.matches || target.matches(":focus-within")) return;

        const frames = target.matches("h1, h2, h3")
          ? [{ clipPath: "inset(-12% 100% -12% 0)" }, { clipPath: "inset(-12% 0% -12% 0)" }]
          : [{ translate: "0 20px" }, { translate: "0 0" }];
        const animation = target.animate(frames, {
          duration: 1050,
          delay: Math.min(index * 45, 180),
          easing: "cubic-bezier(.22, .61, .36, 1)",
          fill: "backwards",
        });
        animations.set(target, animation);
        void animation.finished.then(
          () => animations.delete(target),
          () => animations.delete(target),
        );
      });
    }, { rootMargin: "0px 0px -4% 0px" });

    const observeNewTargets = () => {
      scope.querySelectorAll(revealTargets).forEach((target) => {
        if (observed.has(target)) return;
        observed.add(target);
        observer.observe(target);
      });
    };

    const mutations = new MutationObserver(observeNewTargets);
    mutations.observe(scope, { childList: true, subtree: true });
    observeNewTargets();

    const stopAnimations = () => animations.forEach((animation) => animation.cancel());
    const handleFocus = (event: FocusEvent) => {
      const focused = event.target;
      if (!(focused instanceof Node)) return;
      animations.forEach((animation, target) => {
        if (target.contains(focused)) animation.cancel();
      });
    };

    reducedMotion.addEventListener("change", stopAnimations);
    scope.addEventListener("focusin", handleFocus);
    return () => {
      observer.disconnect();
      mutations.disconnect();
      scope.removeEventListener("focusin", handleFocus);
      reducedMotion.removeEventListener("change", stopAnimations);
      stopAnimations();
    };
  }, []);

  return <span ref={anchorRef} hidden />;
}
