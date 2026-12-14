import { MARIANA_PALETTE } from "./mariana-brand";

export const DEFAULT_HERO_BACKGROUND = MARIANA_PALETTE.backgroundColor;

export function resolveHeroBackgroundColor(settings?: {
  heroBgMode?: string | null;
  heroBgCustomColor?: string | null;
  heroBgDetectedColor?: string | null;
  heroMobileBgDetectedColor?: string | null;
  backgroundColor?: string | null;
} | null): string {
  const colors = [
    settings?.heroBgMode === "MANUAL" ? settings.heroBgCustomColor : null,
    settings?.heroBgDetectedColor,
    settings?.heroMobileBgDetectedColor,
    settings?.backgroundColor,
  ];

  return colors.find((color) => color && /^#[0-9a-f]{6}$/i.test(color))?.toUpperCase() ?? DEFAULT_HERO_BACKGROUND;
}
