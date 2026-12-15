"use client";

import { useLayoutEffect, useRef, type HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function HorizontalSubnav({
  className,
  role = "group",
  activeValue,
  fitMobile = false,
  ...props
}: HTMLAttributes<HTMLDivElement> & { activeValue?: string; fitMobile?: boolean }) {
  const railRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointerId: number; x: number; scrollLeft: number } | null>(null);
  const suppressClick = useRef(false);

  useLayoutEffect(() => {
    const rail = railRef.current;
    if (!rail || rail.scrollWidth <= rail.clientWidth) return;
    const active = rail.querySelector('[aria-current="true"], [aria-current="page"], [aria-selected="true"], [aria-pressed="true"]');
    if (!active) return;
    const railBounds = rail.getBoundingClientRect();
    const itemBounds = active.getBoundingClientRect();
    if (itemBounds.left < railBounds.left) rail.scrollLeft += itemBounds.left - railBounds.left;
    else if (itemBounds.right > railBounds.right) rail.scrollLeft += itemBounds.right - railBounds.right;
  }, [activeValue]);

  return (
    <div
      {...props}
      ref={railRef}
      role={role}
      className={cn(
        "flex w-full min-w-0 max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto rounded-2xl border border-[#E5E5E5] bg-[#F4F4F5] p-1.5 text-xs select-none dark:border-[#2C2C2C] dark:bg-[#141414] sm:w-fit",
        "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:shrink-0 [&>*]:whitespace-nowrap data-[overflowing]:cursor-grab data-[dragging]:cursor-grabbing data-[dragging]:[&_*]:cursor-grabbing",
        fitMobile && "max-sm:flex-wrap max-sm:overflow-visible max-sm:[&>*]:flex-1 max-sm:[&>*]:justify-center max-sm:[&>*]:whitespace-normal",
        className,
      )}
      onPointerEnter={(event) => {
        const rail = event.currentTarget;
        rail.toggleAttribute("data-overflowing", rail.scrollWidth > rail.clientWidth);
      }}
      onPointerDown={(event) => {
        const rail = event.currentTarget;
        if (!event.isPrimary || event.button !== 0) return;
        suppressClick.current = false;
        if (event.pointerType !== "mouse" || rail.scrollWidth <= rail.clientWidth) return;
        drag.current = { pointerId: event.pointerId, x: event.clientX, scrollLeft: rail.scrollLeft };
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (!start || start.pointerId !== event.pointerId) return;
        const rail = event.currentTarget;
        const delta = event.clientX - start.x;
        if (!suppressClick.current) {
          if (Math.abs(delta) < 5) return;
          rail.setPointerCapture(event.pointerId);
          rail.dataset.dragging = "";
          suppressClick.current = true;
        }
        rail.scrollLeft = start.scrollLeft - delta;
      }}
      onPointerLeave={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) drag.current = null;
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => {
        drag.current = null;
        suppressClick.current = false;
      }}
      onLostPointerCapture={(event) => {
        drag.current = null;
        delete event.currentTarget.dataset.dragging;
      }}
      onDragStart={(event) => event.preventDefault()}
      onClickCapture={(event) => {
        if (event.detail !== 0 && suppressClick.current) {
          suppressClick.current = false;
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    />
  );
}
