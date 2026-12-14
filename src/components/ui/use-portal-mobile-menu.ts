"use client";

import { useEffect, useRef, useState } from "react";

export function usePortalMobileMenu() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const menuCloseRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!sidebarOpen) return;

    const desktop = window.matchMedia("(min-width: 64rem)");
    const trigger = menuTriggerRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusFrame = requestAnimationFrame(() =>
      menuCloseRef.current?.focus({ preventScroll: true })
    );

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setSidebarOpen(false);
    }

    function closeOnDesktop(event: MediaQueryListEvent) {
      if (event.matches) setSidebarOpen(false);
    }

    window.addEventListener("keydown", closeOnEscape);
    desktop.addEventListener("change", closeOnDesktop);
    return () => {
      cancelAnimationFrame(focusFrame);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
      desktop.removeEventListener("change", closeOnDesktop);
      if (!desktop.matches) trigger?.focus({ preventScroll: true });
    };
  }, [sidebarOpen]);

  return { sidebarOpen, setSidebarOpen, menuTriggerRef, menuCloseRef };
}
