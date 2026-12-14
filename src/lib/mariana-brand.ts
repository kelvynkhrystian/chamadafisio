export const CHAMADA_FISIO = "Chamada Fisio";
export const MARIANA_NAME = "Mariana de Oliveira";
export const MARIANA_TITLE = "Fisioterapeuta";
export const MARIANA_LOGO = "/mariana/logo.png";
export const MARIANA_HEADER_LOGO = "/mariana/logo2.png";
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

export function publicBrandName(value?: string | null): string | undefined {
  const name = value?.trim();
  if (!name || /^(?:PSI|Chamada PSI|Consultório de Psicologia & Psiquiatria|Profissional Titular)$/i.test(name)) return undefined;
  return name;
}
