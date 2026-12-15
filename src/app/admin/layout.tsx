"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutGroup, MotionConfig, motion } from "motion/react";
import { cn, formatBRL } from "@/lib/utils";
import { resolveAdminContainerClass } from "@/lib/layout-containers";
import { usePortalMobileMenu } from "@/components/ui/use-portal-mobile-menu";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { Button } from "@/components/ui/button";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { KagendaLogo } from "@/components/ui/kagenda-logo";
import { WhatsAppIcon } from "@/components/ui/whatsapp-icon";
import {
  LayoutDashboard,
  Calendar,
  Users,
  Briefcase,
  Boxes,
  DollarSign,
  Globe,
  HardDrive,
  Settings,
  LogOut,
  Menu,
  X,
  Stethoscope,
  ChevronRight,
  BellRing,
  Share2,
  FileText,
  ClipboardList,
  Plus,
  Search,
  ShieldCheck,
} from "pulsoicon-react";

interface NavGroup {
  groupLabel: string;
  items: Array<{
    href: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

const navGroups: NavGroup[] = [
  {
    groupLabel: "Atendimento",
    items: [
      { href: "/admin", label: "Painel Geral", icon: LayoutDashboard },
      { href: "/admin/agenda", label: "Agenda", icon: Calendar },
      { href: "/admin/pacientes", label: "Pacientes", icon: Users },
      { href: "/admin/documentos", label: "Documentos", icon: FileText },
      { href: "/admin/formularios", label: "Formulários", icon: ClipboardList },
    ],
  },
  {
    groupLabel: "Gestão & Receita",
    items: [
      { href: "/admin/servicos", label: "Serviços", icon: Briefcase },
      { href: "/admin/financeiro", label: "Financeiro", icon: DollarSign },
    ],
  },
  {
    groupLabel: "Site & Sistema",
    items: [
      { href: "/admin/minisite", label: "Site", icon: Globe },
      { href: "/admin/paginas-informativas", label: "Páginas Info", icon: FileText },
      { href: "/admin/lembretes", label: "Lembretes", icon: BellRing },
      { href: "/admin/integracoes", label: "Integrações", icon: Share2 },
      { href: "/admin/arquivos", label: "Backup", icon: HardDrive },
      { href: "/admin/configuracoes", label: "Configurações", icon: Settings },
    ],
  },
];

const allNavItems = navGroups.flatMap((g) => g.items);

interface QuickCommandItem {
  id: string;
  label: string;
  group: string;
  href: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
}

const quickCommandItems: QuickCommandItem[] = [
  {
    id: "qa-agenda",
    label: "Novo Agendamento",
    group: "Ações Rápidas",
    href: "/admin/agenda?novo=true",
    keywords: "agendar consulta sessao horario novo",
    icon: Plus,
  },
  {
    id: "qa-paciente",
    label: "Cadastrar Novo Paciente",
    group: "Ações Rápidas",
    href: "/admin/pacientes/novo",
    keywords: "paciente cadastro novo ficha",
    icon: Users,
  },
  {
    id: "qa-formulario",
    label: "Criar Novo Formulário",
    group: "Ações Rápidas",
    href: "/admin/formularios/novo",
    keywords: "formulario questionario anamnese criar novo",
    icon: ClipboardList,
  },
  {
    id: "qa-2fa",
    label: "Segurança, 2FA e Monitoramento Técnico",
    group: "Ações Rápidas",
    href: "/admin/configuracoes?tab=security",
    keywords: "2fa seguranca autenticacao dois fatores qr code monitoramento api",
    icon: ShieldCheck,
  },
  {
    id: "qa-prontuarios",
    label: "Prontuários Clínicos",
    group: "Atendimento",
    href: "/admin/prontuarios",
    keywords: "prontuario evolucao sessao sigilo clinico",
    icon: FileText,
  },
  {
    id: "qa-pacotes",
    label: "Pacotes de Sessões",
    group: "Gestão & Receita",
    href: "/admin/servicos?tab=pacotes",
    keywords: "pacotes sessoes planos recorrencia desconto proposta",
    icon: Boxes,
  },
  {
    id: "qa-horarios",
    label: "Horários de Atendimento",
    group: "Gestão & Receita",
    href: "/admin/servicos?tab=horarios",
    keywords: "horarios turnos disponibilidade atendimento grade semanal",
    icon: Calendar,
  },
  ...navGroups.flatMap((g) =>
    g.items.map((item) => ({
      id: `nav-${item.href}`,
      label: item.label,
      group: g.groupLabel,
      href: item.href,
      keywords: `${item.label} ${g.groupLabel}`,
      icon: item.icon,
    }))
  ),
];

function normalizeSearchText(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function getAdminBreadcrumbLabel(pathname: string): string {
  if (pathname.startsWith("/admin/notificacoes")) return "Notificações";
  if (pathname.startsWith("/admin/lembretes/envios")) return "Envios em massa";
  if (pathname.startsWith("/admin/lembretes/registros")) return "Registros de Lembretes";
  if (pathname.startsWith("/admin/pacientes/")) return "Detalhes do Paciente";
  if (pathname.startsWith("/admin/formularios")) return "Formulários";
  if (pathname.startsWith("/admin/prontuarios")) return "Prontuários";

  const direct = allNavItems.find((n) => n.href === pathname);
  if (direct) return direct.label;

  const parent = allNavItems
    .filter((n) => n.href !== "/admin")
    .find((n) => pathname.startsWith(n.href));
  if (parent) return parent.label;

  return "Painel Geral";
}

function getInitials(name: string): string {
  const parts = (name || "PSI").trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[parts.length - 1][0] || ""}`.toUpperCase();
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { sidebarOpen, setSidebarOpen, menuTriggerRef, menuCloseRef } = usePortalMobileMenu();
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState("");
  const [menuQuery, setMenuQuery] = useState("");
  const [commandActiveIdx, setCommandActiveIdx] = useState(0);

  // Atalho global Ctrl+K / Cmd+K (Lei de Hick + Lei de Miller)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
        setCommandQuery("");
        setCommandActiveIdx(0);
      } else if (e.key === "Escape") {
        setCommandOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const findCommands = (query: string) => {
    const q = normalizeSearchText(query);
    if (!q) return quickCommandItems;
    return quickCommandItems.filter((item) =>
      normalizeSearchText(`${item.label} ${item.group} ${item.keywords}`).includes(q)
    );
  };
  const filteredCommands = findCommands(commandQuery);
  const isSearchingMenu = menuQuery.trim().length > 0;
  const menuResults = isSearchingMenu ? findCommands(menuQuery) : [];

  const handleSelectCommand = (href: string) => {
    setSidebarOpen(false);
    setMenuQuery("");
    setCommandOpen(false);
    setCommandQuery("");
    if (href.includes("/admin/agenda?novo=true")) {
      window.dispatchEvent(new CustomEvent("psi:open-new-appointment"));
    }
    router.push(href);
  };
  const [adminMeta, setAdminMeta] = useState<{
    name: string;
    todayCount: number;
    todayCompletionPct: number;
    monthRealCents: number;
    timezone: string;
  }>({
    name: "Profissional",
    todayCount: 0,
    todayCompletionPct: 0,
    monthRealCents: 0,
    timezone: "America/Sao_Paulo",
  });

  useEffect(() => {
    let active = true;
    fetch("/api/admin/dashboard-stats")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d || d.error) return;
        setAdminMeta({
          name: d.adminDisplayName || "Profissional",
          todayCount: d.todayAppointments?.length ?? 0,
          todayCompletionPct: d.analytics?.todaySummary?.completionRatePct ?? 0,
          monthRealCents: d.revenueMonth?.realCents ?? 0,
          timezone: d.timezone || "America/Sao_Paulo",
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname]);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } catch (e) {
      console.error(e);
    }
  };

  let formattedTodayHeader = "";
  try {
    formattedTodayHeader = new Intl.DateTimeFormat("pt-BR", {
      timeZone: adminMeta.timezone,
      weekday: "short",
      day: "2-digit",
      month: "short",
    }).format(new Date());
  } catch {
    formattedTodayHeader = "";
  }

  const ringRadius = 15;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (Math.min(100, Math.max(0, adminMeta.todayCompletionPct)) / 100) * ringCircumference;

  const breadcrumbLabel = getAdminBreadcrumbLabel(pathname);
  const activeNavHref =
    allNavItems
      .filter((item) =>
        item.href === "/admin"
          ? pathname === "/admin"
          : pathname === item.href || pathname.startsWith(item.href)
      )
      .sort((a, b) => b.href.length - a.href.length)[0]?.href ?? null;

  return (
    <MotionConfig reducedMotion="user">
      <div data-portal-menu-open={sidebarOpen} className="min-h-screen flex bg-[#F8F8F8] dark:bg-[#0C0C0C] text-[#171717] dark:text-[#F5F5F5] selection:bg-[var(--primary)] selection:text-white">
      <aside
        id="admin-portal-menu"
        className="portal-mobile-menu fixed top-0 bottom-0 left-0 z-50 w-64 border-r border-[#E5E5E5] dark:border-[#242424] bg-white dark:bg-[#141414] flex flex-col shadow-xs"
      >
        {/* Brand Header */}
        <div className="h-16 px-5 border-b border-[#E5E5E5] dark:border-[#242424] flex items-center justify-between">
          <Link href="/admin" className="flex items-center gap-2.5 group">
            <KagendaLogo size={36} />
            <div className="flex flex-col">
              <span className="font-heading text-sm font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
                Chamada Fisio
              </span>
              <span className="text-[10px] text-[#737373] dark:text-[#8C8C8C] font-medium">
                Versão 1.0
              </span>
            </div>
          </Link>
          <button
            type="button"
            ref={menuCloseRef}
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-2 rounded-xl bg-white text-[var(--button-outline-fg,var(--button-bg,var(--primary)))] border border-[var(--primary)]/25 hover:bg-[var(--primary)]/[0.04] dark:bg-[#1E1E1E] dark:border-[#2C2C2C] dark:text-[#C0C0C0] dark:hover:bg-[#242424] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
            aria-label="Fechar menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Atalho Rápido de Abertura (+ Novo) inspirado no painel de referência */}
        <div className="px-3.5 pt-3.5 pb-1">
          <Link
            href="/admin/agenda?novo=true"
            onClick={() => {
              setSidebarOpen(false);
              window.dispatchEvent(new CustomEvent("psi:open-new-appointment"));
            }}
          >
            <div className="w-full h-9 px-3 rounded-xl bg-white border border-[var(--primary)]/25 text-[var(--button-outline-fg,var(--button-bg,var(--primary)))] hover:border-[var(--primary)]/50 hover:bg-[var(--primary)]/[0.04] dark:bg-[#1B1B1B] dark:border-[#2C2C2C] dark:text-[#F5F5F5] dark:hover:bg-[#242424] flex items-center justify-between text-xs font-heading font-semibold transition-all shadow-2xs cursor-pointer">
              <span className="flex items-center gap-2">
                <Plus className="h-3.5 w-3.5 text-current" />
                <span>Novo Agendamento</span>
              </span>
              <ChevronRight className="h-3.5 w-3.5 opacity-60" />
            </div>
          </Link>
        </div>

        <form
          role="search"
          aria-label="Busca do menu"
          className="flex items-center gap-2 px-3.5 py-2 lg:hidden"
          onSubmit={(event) => {
            event.preventDefault();
            if (menuResults[0]) handleSelectCommand(menuResults[0].href);
          }}
        >
          <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-[var(--primary)]/25 bg-white px-2.5 text-[var(--primary-text)] focus-within:border-[var(--primary)] dark:border-[#393939] dark:bg-[#1B1B1B] dark:text-[#D0D0D0]">
            <Search className="size-4 shrink-0" aria-hidden="true" />
            <input
              type="search"
              aria-label="Pesquisar no menu"
              placeholder="Pesquisar no menu"
              value={menuQuery}
              onChange={(event) => setMenuQuery(event.target.value)}
              className="min-w-0 flex-1 bg-transparent text-sm focus-visible:outline-none"
            />
          </label>
          <ThemeToggle showLabel />
        </form>

        {isSearchingMenu && (
          <nav aria-label="Resultados da busca" className="min-h-0 flex-1 overflow-y-auto px-3.5 py-2 lg:hidden">
            {menuResults.length > 0 ? menuResults.map(({ href, label, icon: Icon }) => (
              <button
                key={href}
                type="button"
                onClick={() => handleSelectCommand(href)}
                className="flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-[var(--primary-tint)] dark:hover:bg-[#242424]"
              >
                <Icon className="size-4 shrink-0" />
                {label}
              </button>
            )) : <p role="status" className="px-2 text-sm text-[#737373] dark:text-[#A6A6A6]">Nenhum resultado.</p>}
          </nav>
        )}

        {/* Grouped Navigation */}
        <LayoutGroup id="admin-sidebar-nav">
          <motion.nav
            layoutScroll
            className={cn("relative isolate flex-1 px-3 py-2 space-y-2.5 overflow-y-auto overflow-x-hidden", isSearchingMenu && "hidden lg:block")}
          >
            {navGroups.map((group) => (
              <div key={group.groupLabel} className="space-y-0.5">
                <p className="px-3 pb-0.5 text-[10px] font-heading font-bold uppercase tracking-wider text-[#737373] dark:text-[#737373]">
                  {group.groupLabel}
                </p>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.href === activeNavHref;

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setSidebarOpen(false)}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "group/nav relative flex items-center gap-3 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-heading font-medium transition-[color,background-color,transform] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]",
                        isActive
                          ? "text-[var(--button-fg,#ffffff)] font-semibold"
                          : "text-[#525252] dark:text-[#B8B8B8] hover:bg-[#F4F4F5] dark:hover:bg-[#1E1E1E] hover:text-[#171717] dark:hover:text-[#FFFFFF] active:scale-[0.99]"
                      )}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="admin-sidebar-active-pill"
                          aria-hidden="true"
                          transition={{
                            type: "spring",
                            stiffness: 440,
                            damping: 36,
                            mass: 0.85,
                          }}
                          className="portal-nav-highlight pointer-events-none absolute inset-0 z-0 rounded-xl bg-[var(--button-bg,var(--primary))] dark:bg-[var(--button-bg,var(--primary))] shadow-sm"
                          style={{
                            background:
                              "linear-gradient(135deg, var(--button-bg, #CA4C0A) 0%, var(--primary, #EA580C) 100%)",
                          }}
                        />
                      )}
                      <span
                        className={cn(
                          "relative z-10 flex items-center justify-center shrink-0 transition-transform duration-200",
                          !isActive && "group-hover/nav:translate-x-0.5"
                        )}
                      >
                        <Icon
                          className={cn(
                            "h-4 w-4 shrink-0 transition-colors duration-200",
                            isActive
                              ? "text-white"
                              : "text-[#737373] dark:text-[#8C8C8C] group-hover/nav:text-[#171717] dark:group-hover/nav:text-[#F5F5F5]"
                          )}
                        />
                      </span>
                      <span className="relative z-10 truncate">{item.label}</span>
                      <ChevronRight aria-hidden="true" className="portal-mobile-chevron relative z-10 ml-auto size-4 shrink-0" />
                    </Link>
                  );
                })}
              </div>
            ))}
          </motion.nav>
        </LayoutGroup>

        {/* Bottom Compact Summary + Logout */}
        <div className="p-3.5 border-t border-[#E5E5E5] dark:border-[#242424] space-y-2.5">
          <div className="p-3 rounded-xl bg-[#F8F8F8] dark:bg-[#1A1A1A] border border-[#E5E5E5] dark:border-[#2C2C2C] flex items-center gap-3">
            <div className="relative h-9 w-9 shrink-0">
              <svg width="36" height="36" viewBox="0 0 36 36" className="-rotate-90">
                <circle
                  cx="18"
                  cy="18"
                  r={ringRadius}
                  fill="none"
                  strokeWidth="3.5"
                  className="stroke-[#E5E5E5] dark:stroke-[#2C2C2C]"
                />
                <circle
                  cx="18"
                  cy="18"
                  r={ringRadius}
                  fill="none"
                  strokeWidth="3.5"
                  stroke="var(--primary, #EA580C)"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  strokeLinecap="round"
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold tabular-nums text-[#171717] dark:text-[#F5F5F5]">
                {adminMeta.todayCompletionPct}%
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-medium text-[#737373] dark:text-[#8C8C8C]">
                Hoje no consultório
              </p>
              <p className="font-heading text-xs font-bold text-[#171717] dark:text-[#F5F5F5] tabular-nums truncate">
                {formatBRL(adminMeta.monthRealCents)}/mês
              </p>
              <p className="text-[10px] text-[#737373] dark:text-[#A6A6A6] tabular-nums">
                {adminMeta.todayCount} {adminMeta.todayCount === 1 ? "sessão hoje" : "sessões hoje"}
              </p>
            </div>
          </div>

          {/* Botão de Suporte Técnico */}
          <a
            href="https://wa.me/5598991054292?text=Ol%C3%A1%2C%20vim%20do%20Chamada%20PSI%2C%20preciso%20de%20suporte"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full h-9 px-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 transition-all flex items-center justify-center gap-2 text-xs font-heading font-semibold shadow-2xs"
          >
            <WhatsAppIcon className="h-4 w-4 shrink-0" variant="original" />
            <span>Suporte no WhatsApp</span>
          </a>

          <Button
            type="button"
            variant="ghost"
            className="w-full justify-start bg-white border border-red-200/80 text-red-600 hover:bg-red-50 hover:border-red-300 dark:bg-transparent dark:border-transparent dark:text-[#F87171] dark:hover:bg-[#2A1818] gap-2 rounded-xl h-9"
            onClick={handleLogout}
          >
            <LogOut className="h-4 w-4 text-current" />
            <span>Sair do Sistema</span>
          </Button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div inert={sidebarOpen} className="portal-mobile-content flex-1 flex flex-col lg:pl-64 min-w-0">
        <header className="h-16 border-b border-[#E5E5E5] dark:border-[#242424] bg-white/95 dark:bg-[#141414]/95 backdrop-blur-md sticky top-0 z-30 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <Link href="/admin" className="flex min-w-0 items-center gap-2 lg:hidden">
              <KagendaLogo size={34} />
              <span className="truncate font-heading text-sm font-bold">Chamada Fisio</span>
            </Link>
            <div className="hidden lg:flex items-center gap-1.5 text-xs sm:text-sm text-[#737373] dark:text-[#8C8C8C] min-w-0 truncate">
              <span className="hidden sm:inline shrink-0">Admin</span>
              <ChevronRight className="hidden sm:block h-3.5 w-3.5 shrink-0 text-[#737373] dark:text-[#525252]" />
              <span
                key={breadcrumbLabel}
                className="font-heading font-semibold text-[#171717] dark:text-[#F5F5F5] truncate animate-admin-crumb"
              >
                {breadcrumbLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setCommandOpen(true);
                setCommandQuery("");
                setCommandActiveIdx(0);
              }}
              aria-label="Busca rápida (Ctrl+K)"
              title="Busca rápida (Ctrl+K)"
              className="hidden lg:inline-flex items-center gap-2 h-9 px-2.5 sm:px-3 rounded-xl bg-[#F8F8F8] dark:bg-[#1B1B1B] border border-[#E5E5E5] dark:border-[#2C2C2C] text-xs text-[#525252] dark:text-[#A6A6A6] hover:border-[var(--primary)]/50 hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors cursor-pointer"
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden md:inline">Ir para...</span>
              <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono rounded bg-white dark:bg-[#262626] border border-[#E5E5E5] dark:border-[#333333] text-[#737373] dark:text-[#A6A6A6]">
                Ctrl K
              </kbd>
            </button>

            {formattedTodayHeader && (
              <div className="hidden lg:inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F8F8F8] dark:bg-[#1B1B1B] border border-[#E5E5E5] dark:border-[#2C2C2C] text-xs font-medium text-[#525252] dark:text-[#CCCCCC]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--primary)]" />
                <span className="capitalize">{formattedTodayHeader}</span>
              </div>
            )}

            <Link href="/" target="_blank" className="hidden lg:inline-flex" title="Abrir Site público em nova aba" aria-label="Abrir Site público em nova aba">
              <Button variant="outline" size="sm" className="hidden sm:inline-flex text-xs gap-1.5 rounded-xl">
                <Globe className="h-3.5 w-3.5 text-current" />
                <span>Ver Site</span>
              </Button>
            </Link>
            <div className="hidden lg:block"><ThemeToggle /></div>
            <NotificationBell role="ADMIN" />
            <button
              type="button"
              ref={menuTriggerRef}
              aria-controls="admin-portal-menu"
              aria-expanded={sidebarOpen}
              onClick={() => {
                setMenuQuery("");
                setSidebarOpen(true);
              }}
              className="lg:hidden p-2 rounded-xl bg-white text-[var(--button-outline-fg,var(--button-bg,var(--primary)))] border border-[var(--primary)]/25 hover:bg-[var(--primary)]/[0.04] dark:bg-[#1E1E1E] dark:border-[#2C2C2C] dark:text-[#D0D0D0] dark:hover:bg-[#242424] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
              aria-label="Abrir menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <Link
              href="/admin/configuracoes"
              className="hidden lg:flex items-center gap-2.5 pl-2 ml-0.5 border-l border-[#E5E5E5] dark:border-[#2C2C2C] hover:opacity-85 transition-opacity"
              title="Configurações do perfil"
            >
              <div
                className="h-8 w-8 rounded-full text-white flex items-center justify-center font-heading font-bold text-xs shrink-0 shadow-2xs"
                style={{
                  background:
                    "linear-gradient(135deg, var(--button-bg, #CA4C0A) 0%, var(--primary, #EA580C) 100%)",
                }}
              >
                {getInitials(adminMeta.name)}
              </div>
              <div className="hidden xl:flex flex-col leading-tight text-left">
                <span className="text-xs font-heading font-semibold text-[#171717] dark:text-[#F5F5F5] max-w-[130px] truncate">
                  {adminMeta.name}
                </span>
                <span className="text-[10px] text-[#737373] dark:text-[#8C8C8C]">
                  Titular Admin
                </span>
              </div>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 w-full">
          <div
            key={pathname}
            className={cn(
              resolveAdminContainerClass(pathname),
              pathname !== "/admin" && "admin-page-stage"
            )}
          >
            {children}
          </div>
        </main>
      </div>

      {/* Paleta de Busca Rápida (Ctrl+K — Lei de Hick + Lei de Miller) */}
      {commandOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 backdrop-blur-xs pt-[12vh] px-4"
          onClick={() => setCommandOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Navegação rápida do painel"
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-white dark:bg-[#191919] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[#E5E5E5] dark:border-[#262626]">
              <Search className="h-4 w-4 text-[#737373] dark:text-[#8C8C8C] shrink-0" />
              <input
                autoFocus
                type="text"
                value={commandQuery}
                onChange={(e) => {
                  setCommandQuery(e.target.value);
                  setCommandActiveIdx(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setCommandActiveIdx((prev) =>
                      filteredCommands.length > 0 ? (prev + 1) % filteredCommands.length : 0
                    );
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setCommandActiveIdx((prev) =>
                      filteredCommands.length > 0
                        ? (prev - 1 + filteredCommands.length) % filteredCommands.length
                        : 0
                    );
                  } else if (e.key === "Enter" && filteredCommands[commandActiveIdx]) {
                    e.preventDefault();
                    handleSelectCommand(filteredCommands[commandActiveIdx].href);
                  }
                }}
                placeholder="Buscar tela ou ação (ex: agenda, 2fa, novo paciente, financeiro)..."
                className="flex-1 bg-transparent text-sm text-[#171717] dark:text-[#F5F5F5] placeholder:text-[#737373] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setCommandOpen(false)}
                className="text-[11px] font-mono px-1.5 py-0.5 rounded border border-[#E5E5E5] dark:border-[#333333] text-[#737373] hover:text-[#171717] dark:hover:text-[#F5F5F5] cursor-pointer"
              >
                ESC
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-2 space-y-1">
              {filteredCommands.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#737373] dark:text-[#8C8C8C]">
                  Nenhum atalho encontrado para &ldquo;{commandQuery}&rdquo;.
                </div>
              ) : (
                filteredCommands.map((item, idx) => {
                  const Icon = item.icon;
                  const isHighlighted = idx === commandActiveIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setCommandActiveIdx(idx)}
                      onClick={() => handleSelectCommand(item.href)}
                      className={cn(
                        "w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer",
                        isHighlighted
                          ? "bg-[var(--primary)]/12 text-[#171717] dark:text-[#F5F5F5]"
                          : "text-[#404040] dark:text-[#CCCCCC] hover:bg-[#F5F5F5] dark:hover:bg-[#222222]"
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={cn(
                            "h-8 w-8 rounded-lg flex items-center justify-center shrink-0",
                            isHighlighted
                              ? "bg-[var(--primary)] text-white"
                              : "bg-[#F3F3F3] dark:bg-[#242424] text-[#737373] dark:text-[#A6A6A6]"
                          )}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">{item.label}</p>
                          <p className="text-[11px] text-[#737373] dark:text-[#8C8C8C]">{item.group}</p>
                        </div>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 text-[#A3A3A3] shrink-0" />
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
    </MotionConfig>
  );
}
