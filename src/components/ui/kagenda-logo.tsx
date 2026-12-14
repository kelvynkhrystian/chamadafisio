import React from "react";
import { cn } from "@/lib/utils";

interface ChamadaPsiLogoProps {
  className?: string;
  size?: number;
}

/**
 * Logotipo oficial Chamada PSI — Versão 1.0
 * Símbolo Ψ (Psi) geométrico em container com gradiente de alta fidelidade visual.
 */
export function ChamadaPsiLogo({ className, size = 36 }: ChamadaPsiLogoProps) {
  const iconSize = Math.max(18, Math.round(size * 0.6));

  return (
    <div
      className={cn(
        "rounded-xl flex items-center justify-center text-white shadow-sm transition-transform group-hover:scale-105 select-none shrink-0",
        className
      )}
      style={{
        width: size,
        height: size,
        background:
          "linear-gradient(135deg, var(--button-bg, #CA4C0A) 0%, var(--primary, #EA580C) 100%)",
      }}
      aria-hidden="true"
    >
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="text-white"
      >
        <path
          d="M12 3.5V20.5M5.5 6.5C5.5 11.2 8.2 14.2 12 14.2C15.8 14.2 18.5 11.2 18.5 6.5M9.2 20.5H14.8"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

/** Alias de compatibilidade para importações legadas */
export const KagendaLogo = ChamadaPsiLogo;
