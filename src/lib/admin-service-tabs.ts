export const ADMIN_SERVICES_PATH = "/admin/servicos";

export const SERVICE_TABS = {
  services: "Serviços",
  packages: "Pacotes",
  horarios: "Horários",
  general: "Configurações Gerais",
} as const;

export type ServiceTab = keyof typeof SERVICE_TABS;

export function getServiceTab(value: string | null): ServiceTab {
  switch (value) {
    case "packages":
    case "pacotes":
      return "packages";
    case "horarios":
    case "horario":
      return "horarios";
    case "general":
    case "configuracoes":
      return "general";
    default:
      return "services";
  }
}

export function serviceTabHref(tab: ServiceTab): string {
  return tab === "services" ? ADMIN_SERVICES_PATH : `${ADMIN_SERVICES_PATH}?tab=${tab}`;
}
