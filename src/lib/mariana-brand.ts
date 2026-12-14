export const CHAMADA_FISIO = "Chamada Fisio";
export const MARIANA_NAME = "Mariana de Oliveira";
export const MARIANA_TITLE = "Fisioterapeuta";
export const MARIANA_LOGO = "/mariana/logo.png";
export const MARIANA_HEADER_LOGO = "/mariana/logo2.png";
export const MARIANA_PORTRAIT = "/mariana/retrato.png";
export const MARIANA_SUBTITLE = "Mais movimento, mais qualidade de vida!";
export const MARIANA_ABOUT = "Meu trabalho em fisioterapia começa com uma avaliação para entender suas necessidades e definir objetivos de cuidado com você.";

export const MARIANA_PALETTE = {
  primaryColor: "#677D57",
  buttonColor: "#677D57",
  secondaryColor: "#E8EFE1",
  accentColor: "#A7B89B",
  backgroundColor: "#F8FAF5",
  textColor: "#171717",
};

export const MARIANA_THEME = "VERDE_OLIVA";

export const MARIANA_BENEFITS = [
  { id: "movimento", icon: "HandHeart", customIconUrl: "/mariana/movimento.svg", title: "Movimento", subtitle: "Que reabilita", isVisible: true, order: 1 },
  { id: "saude", icon: "Activity", customIconUrl: "/mariana/saude.svg", title: "Saúde", subtitle: "Com precisão", isVisible: true, order: 2 },
  { id: "bem-estar", icon: "Heart", customIconUrl: "/mariana/bem-estar.svg", title: "Bem-estar", subtitle: "Que transforma", isVisible: true, order: 3 },
];

export const MARIANA_SITE_DEFAULTS = {
  clinicName: CHAMADA_FISIO,
  tagline: MARIANA_SUBTITLE,
  heroTitle: MARIANA_NAME,
  heroSubtitle: MARIANA_SUBTITLE,
  aboutText: MARIANA_ABOUT,
  themeName: MARIANA_THEME,
  ...MARIANA_PALETTE,
  logoUrl: MARIANA_LOGO,
  logoHorizontalUrl: MARIANA_HEADER_LOGO,
  faviconUrl: MARIANA_LOGO,
  heroMediaUrl: MARIANA_PORTRAIT,
  heroMobileMediaUrl: MARIANA_PORTRAIT,
  aboutMediaUrl: MARIANA_LOGO,
  benefitsJson: JSON.stringify(MARIANA_BENEFITS),
};

export const MARIANA_PROFILE_DEFAULTS = {
  fullName: MARIANA_NAME,
  displayName: MARIANA_NAME,
  title: MARIANA_TITLE,
  crpCrm: "",
  bio: MARIANA_ABOUT,
};

type PaletteFields = Partial<Record<keyof typeof MARIANA_PALETTE, string | null>>;

export function usesInheritedPalette(site?: PaletteFields | null): boolean {
  return site?.primaryColor?.toLowerCase() === "#0d9488" &&
    site.buttonColor?.toLowerCase() === "#0d9488" &&
    site.secondaryColor?.toLowerCase() === "#0f766e" &&
    site.accentColor?.toLowerCase() === "#f59e0b" &&
    site.backgroundColor?.toLowerCase() === "#f8fafc" &&
    site.textColor?.toLowerCase() === "#0f172a";
}

export function publicBrandName(value?: string | null): string | undefined {
  const name = value?.trim();
  if (!name || /^(?:PSI|Chamada PSI|Consultório de Psicologia & Psiquiatria|Profissional Titular|(?:Dr\(a\)\. )?Profissional PSI)$/i.test(name)) return undefined;
  return name;
}
