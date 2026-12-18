"use client";

import { useTheme } from "@/components/theme-provider";
import { Moon, Sun } from "pulsoicon-react";
import { Button } from "./button";
import { cn } from "@/lib/utils";

export function ThemeToggle({ showLabel = false, className }: { showLabel?: boolean; className?: string }) {
  const { theme, toggleTheme, isDarkAllowed } = useTheme();

  // Dark mode é permitido EXCLUSIVAMENTE nas rotas autenticadas (/admin/* e /paciente/*)
  // O MiniSite e páginas públicas NUNCA exibem o seletor de tema escuro
  if (!isDarkAllowed) return null;

  return (
    <Button
      type="button"
      variant="outline"
      size={showLabel ? "sm" : "icon"}
      onClick={(e) => {
        e.preventDefault();
        toggleTheme();
      }}
      aria-label={theme === "dark" ? "Mudar para modo claro" : "Mudar para modo escuro"}
      title={theme === "dark" ? "Mudar para modo claro" : "Mudar para modo escuro"}
      className={cn(
        "rounded-xl bg-white text-[var(--button-outline-fg,var(--primary))] border-[#E5E5E5] hover:border-[var(--primary)]/40 hover:bg-[var(--primary)]/[0.04] dark:bg-[#1E1E1E] dark:border-[#2C2C2C] dark:text-[#F5F5F5] dark:hover:bg-[#262626] transition-colors cursor-pointer",
        showLabel && "h-10 shrink-0 gap-1.5 px-2.5 whitespace-nowrap",
        className
      )}
    >
      {theme === "dark" ? (
        <Sun className="h-4 w-4 text-[var(--primary)] transition-transform hover:rotate-45" />
      ) : (
        <Moon className="h-4 w-4 text-current transition-transform hover:-rotate-12" />
      )}
      {showLabel && <span>{theme === "dark" ? "Tema escuro" : "Tema claro"}</span>}
    </Button>
  );
}
