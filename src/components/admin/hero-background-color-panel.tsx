"use client";

import {
  Palette,
  Sparkles,
  Loader2,
  Check,
  Save,
} from "pulsoicon-react";
import { Button } from "@/components/ui/button";
import { DEFAULT_HERO_BACKGROUND, resolveHeroBackgroundColor } from "@/lib/hero-background";
import { MARIANA_NAME, MARIANA_TITLE } from "@/lib/mariana-brand";

export interface HeroBackgroundColorPanelProps {
  heroBgMode: "AUTO" | "MANUAL";
  onChangeMode: (mode: "AUTO" | "MANUAL") => void;
  heroBgDetectedColor: string | null;
  onChangeHeroDetectedColor: (hex: string) => void;
  heroMobileBgDetectedColor: string | null;
  heroBgCustomColor: string;
  onChangeHeroCustomColor: (hex: string) => void;
  hasDesktopMedia: boolean;
  hasMobileMedia: boolean;
  detectingColorSlot: "hero" | "hero_mobile" | null;
  onDetectColor: (slot: "hero" | "hero_mobile") => void;
  isDirty: boolean;
  isSaving: boolean;
  onSave: () => void;
  previewName?: string;
  previewTitle?: string;
  previewCrp?: string;
}

const STUDIO_BG_PRESETS: ReadonlyArray<{ label: string; hex: string }> = [
  { label: "Verde claro padrão", hex: DEFAULT_HERO_BACKGROUND },
  { label: "Linho Claro", hex: "#F5F1EA" },
  { label: "Estúdio Quente", hex: "#EBE9DF" },
  { label: "Areia Suave", hex: "#E6E4DA" },
  { label: "Branco Puro", hex: "#FFFFFF" },
  { label: "Gelo Neutro", hex: "#F4F6F8" },
  { label: "Pêssego Sutil", hex: "#FBF2EA" },
  { label: "Verde Névoa", hex: "#F1F6F2" },
];

function sanitizeHexInput(value: string): string {
  const clean = value.trim().toUpperCase();
  if (!clean) return "#";
  return clean.startsWith("#") ? clean.slice(0, 7) : `#${clean.slice(0, 6)}`;
}

export function HeroBackgroundColorPanel({
  heroBgMode,
  onChangeMode,
  heroBgDetectedColor,
  onChangeHeroDetectedColor,
  heroMobileBgDetectedColor,
  heroBgCustomColor,
  onChangeHeroCustomColor,
  hasDesktopMedia,
  hasMobileMedia,
  detectingColorSlot,
  onDetectColor,
  isDirty,
  isSaving,
  onSave,
  previewName = MARIANA_NAME,
  previewTitle = MARIANA_TITLE,
  previewCrp = "",
}: HeroBackgroundColorPanelProps) {
  const sharedColors = { heroBgDetectedColor, heroMobileBgDetectedColor };
  const autoColor = resolveHeroBackgroundColor(sharedColors);
  const previewBgColor = resolveHeroBackgroundColor({ ...sharedColors, heroBgMode, heroBgCustomColor });
  const isAutomatic = heroBgMode === "AUTO";
  const detectionSlot = hasDesktopMedia ? "hero" : hasMobileMedia ? "hero_mobile" : null;
  const inputValue = isAutomatic ? heroBgDetectedColor || autoColor : heroBgCustomColor;
  const setColor = isAutomatic ? onChangeHeroDetectedColor : onChangeHeroCustomColor;

  return (
    <div className="p-4 sm:p-5 rounded-2xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#FAFAFA] dark:bg-[#141414] space-y-5">
      {/* Cabeçalho + Alternador Automático / Manual */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[var(--primary)]/12 border border-[var(--primary)]/20 text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
            <Palette className="w-4 h-4" />
          </div>
          <div className="space-y-0.5">
            <h4 className="text-sm font-semibold text-[#171717] dark:text-[#F5F5F5]">
              Cor de fundo da capa
            </h4>
            <p className="text-xs text-[#737373] dark:text-[#A6A6A6]">
              A mesma cor aparece na capa e nas telas públicas. Detecte pela mídia ou escolha um tom.
            </p>
          </div>
        </div>

        {/* Modo Automático vs Manual */}
        <div className="inline-flex items-center p-1 rounded-xl bg-[#EFEFEF] dark:bg-[#1C1C1C] border border-[#E5E5E5] dark:border-[#2C2C2C] shrink-0 self-start md:self-auto">
          <button
            type="button"
            onClick={() => onChangeMode("AUTO")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              heroBgMode === "AUTO"
                ? "bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#ffffff)] shadow-xs"
                : "text-[#525252] dark:text-[#A6A6A6] hover:text-[#171717] dark:hover:text-[#F5F5F5]"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Pela mídia</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (heroBgMode !== "MANUAL" && !heroBgCustomColor) {
                onChangeHeroCustomColor(autoColor);
              }
              onChangeMode("MANUAL");
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              heroBgMode === "MANUAL"
                ? "bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#ffffff)] shadow-xs"
                : "text-[#525252] dark:text-[#A6A6A6] hover:text-[#171717] dark:hover:text-[#F5F5F5]"
            }`}
          >
            <Palette className="w-3.5 h-3.5 shrink-0" />
            <span>Escolher cor</span>
          </button>
        </div>
      </div>

      {/* Corpo: Controles à esquerda + Prévia Visual ao vivo à direita */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-7 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <label htmlFor="hero-background-hex" className="block text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
              Cor de fundo
            </label>
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="color"
                value={previewBgColor}
                onChange={(e) => setColor(e.target.value.toUpperCase())}
                aria-label="Selecionar cor de fundo da capa"
                className="h-10 w-11 shrink-0 cursor-pointer rounded-lg border border-[#D4D4D4] bg-transparent p-1 dark:border-[#3A3A3A]"
              />
              <input
                id="hero-background-hex"
                type="text"
                value={inputValue}
                onChange={(e) => setColor(sanitizeHexInput(e.target.value))}
                maxLength={7}
                placeholder={previewBgColor}
                className="h-10 w-32 rounded-xl border border-[#E5E5E5] bg-white px-3 font-mono text-sm text-[#171717] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/30 dark:border-[#2C2C2C] dark:bg-[#121212] dark:text-[#F5F5F5]"
              />
              {isAutomatic && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => detectionSlot && onDetectColor(detectionSlot)}
                  disabled={!detectionSlot || detectingColorSlot !== null}
                  className="h-10 gap-1.5"
                >
                  {detectingColorSlot ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5 text-[var(--primary)]" />}
                  {detectingColorSlot ? "Detectando…" : "Detectar pela mídia"}
                </Button>
              )}
            </div>
          </div>

          {/* Paleta Rápida de Tons de Estúdio */}
          <div className="space-y-2">
            <span className="text-[11px] font-semibold text-[#525252] dark:text-[#A6A6A6] block">
              Tons claros
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {STUDIO_BG_PRESETS.map((preset) => {
                const isSelected = previewBgColor === preset.hex;
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    onClick={() => setColor(preset.hex)}
                    title={`${preset.label} (${preset.hex})`}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-all cursor-pointer ${
                      isSelected
                        ? "border-[var(--primary)] bg-[var(--primary)]/10 text-[#171717] dark:text-[#F5F5F5] shadow-2xs"
                        : "border-[#E5E5E5] dark:border-[#2C2C2C] bg-white dark:bg-[#191919] text-[#525252] dark:text-[#CCCCCC] hover:border-[var(--primary)]/50"
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full border border-black/15 shrink-0 flex items-center justify-center"
                      style={{ backgroundColor: preset.hex }}
                    >
                      {isSelected && <Check className="w-2.5 h-2.5 text-slate-800" />}
                    </span>
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Prévia Visual Ao Vivo */}
        <div className="xl:col-span-5 flex flex-col justify-between rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] overflow-hidden bg-white dark:bg-[#191919]">
          <div className="px-3.5 py-2 border-b border-[#E5E5E5] dark:border-[#262626] bg-[#F8F8F8] dark:bg-[#161616] flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#737373] dark:text-[#8E8E8E]">
              Prévia do Fundo
            </span>
          </div>

          <div
            className="flex-1 p-5 flex flex-col items-center justify-center text-center space-y-2.5 min-h-[168px] transition-colors duration-200"
            style={{ backgroundColor: previewBgColor }}
          >
            <span className="inline-block px-3 py-0.5 rounded-full bg-[var(--button-bg,var(--primary))] text-white text-[10px] font-semibold uppercase tracking-wider shadow-2xs">
              {previewCrp || "CRP 06/184920"}
            </span>
            <p className="font-display italic font-bold text-2xl text-[var(--primary)] leading-tight">
              {previewName || "Dra. Helena Martins"}
            </p>
            <p className="text-[10px] font-heading font-bold uppercase tracking-[0.18em] text-slate-800">
              {previewTitle || "PSICÓLOGA CLÍNICA"}
            </p>
            <span className="inline-flex items-center px-4 py-1.5 rounded-xl bg-[var(--button-bg,var(--primary))] text-white text-[10px] font-semibold uppercase tracking-wider shadow-xs">
              Agende sua consulta
            </span>
          </div>

          <div className="px-3.5 py-2 border-t border-[#E5E5E5] dark:border-[#262626] bg-[#F8F8F8] dark:bg-[#161616] flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono text-[#525252] dark:text-[#A6A6A6]">
              Cor ativa: <strong className="text-[#171717] dark:text-[#F5F5F5]">{previewBgColor}</strong>
            </span>
            <Button
              type="button"
              size="sm"
              variant={isDirty ? "primary" : "outline"}
              disabled={!isDirty || isSaving}
              isLoading={isSaving}
              onClick={onSave}
              className="h-7 px-2.5 text-[11px] gap-1 rounded-lg"
            >
              {!isSaving && <Save className="w-3 h-3" />}
              <span>{isSaving ? "Salvando..." : "Aplicar Cor"}</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
