/**
 * Escala semântica de largura de conteúdo para Desktop (Admin e Paciente).
 *
 * Baseada em padrões ergonômicos de SaaS modernos (Linear, Stripe, Vercel, Refactoring UI):
 * evita esticar formulários e textos em 100% de monitores Full HD / Ultrawide (fadiga ocular)
 * mantendo cada tipo de tela no seu limite confortável de leitura e operação:
 *
 * - `reading`  (`max-w-3xl` / 768px): leitura focada, anamnese, preenchimento de formulário individual
 * - `focused`  (`max-w-4xl` / 896px): formulários estruturados, perfil, notificações, detalhes individuais
 * - `standard` (`max-w-6xl` / 1152px — ~75–80% no desktop): dashboards, listagens, financeiro, site, configurações
 * - `wide`     (`max-w-[1360px]` — ~85% no desktop): grades densas com muitas colunas (Agenda semanal e editor split-view)
 */

export type LayoutContainerTier = "reading" | "focused" | "standard" | "wide";

export const LAYOUT_CONTAINER_CLASS: Record<LayoutContainerTier, string> = {
  reading: "max-w-3xl",
  focused: "max-w-4xl",
  standard: "max-w-6xl",
  wide: "max-w-[1360px]",
};

export function resolveAdminContainerTier(pathname: string | null | undefined): LayoutContainerTier {
  const path = (pathname || "/admin").replace(/\/+$/, "") || "/admin";

  // Telas densas com grade semanal de 7 colunas ou editor lado a lado (split-view)
  if (
    path === "/admin/agenda" ||
    /^\/admin\/paginas-informativas\/[^/]+$/.test(path)
  ) {
    return "wide";
  }

  // Telas focadas de formulário, criação/edição isolada, notificações e detalhes individuais
  if (
    path === "/admin/notificacoes" ||
    path === "/admin/pacientes/novo" ||
    /^\/admin\/pacientes\/[^/]+\/editar$/.test(path) ||
    path === "/admin/formularios/novo" ||
    path === "/admin/formularios/importar" ||
    /^\/admin\/formularios\/[^/]+\/editar$/.test(path) ||
    /^\/admin\/lembretes\/registros\/[^/]+$/.test(path) ||
    /^\/admin\/integracoes\/email\/[^/]+$/.test(path) ||
    /^\/admin\/integracoes\/pagamentos\/[^/]+$/.test(path)
  ) {
    return "focused";
  }

  // Padrão (~75–80% da área útil no desktop): dashboards, listas, serviços, financeiro, site, backup, configurações
  return "standard";
}

export function resolvePatientContainerTier(pathname: string | null | undefined): LayoutContainerTier {
  const path = (pathname || "/paciente").replace(/\/+$/, "") || "/paciente";

  // Leitura/preenchimento focado de coluna única (65–80 caracteres por linha)
  if (
    path === "/paciente/anamnese" ||
    path === "/paciente/verificar-email" ||
    /^\/paciente\/formularios\/[^/]+$/.test(path)
  ) {
    return "reading";
  }

  // Formulários e listas compactas do paciente
  if (
    path === "/paciente/perfil" ||
    path === "/paciente/notificacoes"
  ) {
    return "focused";
  }

  // Padrão (~75–80% da área útil no desktop): painel principal, lista de formulários, financeiro, documentos
  return "standard";
}

export function resolveAdminContainerClass(pathname: string | null | undefined): string {
  return `mx-auto w-full ${LAYOUT_CONTAINER_CLASS[resolveAdminContainerTier(pathname)]}`;
}

export function resolvePatientContainerClass(pathname: string | null | undefined): string {
  return `mx-auto w-full ${LAYOUT_CONTAINER_CLASS[resolvePatientContainerTier(pathname)]}`;
}
