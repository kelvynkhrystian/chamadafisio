export const DEFAULT_HERO_BACKGROUND = "#F6F5EE";

export function resolveHeroBackgroundColor(settings?: {
  heroBgMode?: string | null;
  heroBgCustomColor?: string | null;
  heroBgDetectedColor?: string | null;
  heroMobileBgDetectedColor?: string | null;
} | null): string {
  const colors = [
    settings?.heroBgMode === "MANUAL" ? settings.heroBgCustomColor : null,
    settings?.heroBgDetectedColor,
    settings?.heroMobileBgDetectedColor,
  ];

  return colors.find((color) => color && /^#[0-9a-f]{6}$/i.test(color))?.toUpperCase() ?? DEFAULT_HERO_BACKGROUND;
}
