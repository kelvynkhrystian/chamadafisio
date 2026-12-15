"use client";

import { HorizontalSubnav } from "@/components/ui/horizontal-subnav";
import React, { useEffect, useState, useRef } from "react";
import Link from "next/link";
import {
  animatePageEnter,
  animateKpiEntrance,
  gsap,
  isReducedMotion,
  useGSAP,
} from "@/lib/animation/gsap";
import {
  formatBRL,
  formatTime,
  formatDate,
  formatActivityAction,
  formatAppointmentStatus,
  resolveMeetingEntryHref,
} from "@/lib/utils";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  MiniSparkline,
  LollipopPerformanceChart,
} from "@/components/admin/analytics-charts";
import {
  Calendar,
  Users,
  Clock,
  DollarSign,
  Video,
  Plus,
  ArrowRight,
  HardDrive,
  CalendarCheck,
  TrendingUp,
  TrendingDown,
  Activity,
  Globe,
  Mail,
  AlertTriangle,
  BarChart3,
} from "pulsoicon-react";

interface PerformanceBucket {
  dateKey?: string;
  monthKey?: string;
  label: string;
  totalCents: number;
  presentialCents: number;
  onlineCents: number;
  packageCents: number;
  simulatedCents: number;
  sessionsCount: number;
}

interface DashboardData {
  timezone?: string;
  adminDisplayName?: string;
  todayAppointments: Array<{
    id: string;
    startAt: string;
    endAt: string;
    modality: string;
    status: string;
    patient: { fullName: string; phone: string };
    service: { name: string; durationMinutes: number };
    meetingUrlSnapshot?: string;
  }>;
  nextAppointments: Array<{
    id: string;
    startAt: string;
    endAt: string;
    modality: string;
    status: string;
    patient: { fullName: string; phone: string };
    service: { name: string; durationMinutes: number };
  }>;
  activePatientsCount: number;
  pendingApprovalsCount: number;
  pendingPaymentsCount: number;
  pendingBalanceCents: number;
  revenueMonth: {
    realCents: number;
    simulatedCents: number;
    totalCombinedCents: number;
  };
  storage: {
    fileCount: number;
    totalBytes: number;
  };
  recentActivity: Array<{
    id: string;
    action: string;
    resource: string;
    createdAt: string;
  }>;
  messageDeliveryStats?: {
    totalAttempts: number;
    accepted: number;
    delivered: number;
    failed: number;
    pending: number;
    simulated: number;
    hasFailures: boolean;
  };
  analytics?: {
    todaySummary: {
      total: number;
      completed: number;
      online: number;
      presential: number;
      completionRatePct: number;
    };
    monthSummary: {
      realCents: number;
      prevMonthRealCents: number;
      simulatedCents: number;
      revenueDeltaPct: number;
      patientsDeltaPct: number;
      patientsLast30: number;
      monthAppointmentsTotal: number;
      monthCompletedCount: number;
      monthConfirmedCount: number;
      monthCancelledCount: number;
      monthCompletionPct: number;
      collectionRatePct: number;
    };
    sparklines: {
      revenue7d: number[];
      appointments7d: number[];
      patients7d: number[];
      pending7d: number[];
    };
    performanceSeries: {
      days30: PerformanceBucket[];
      months6: PerformanceBucket[];
    };
  };
}

function getTimeGreeting(tz?: string): string {
  try {
    const hourStr = new Intl.DateTimeFormat("pt-BR", {
      timeZone: tz || "America/Sao_Paulo",
      hour: "2-digit",
      hour12: false,
    }).format(new Date());
    const hour = parseInt(hourStr, 10);
    if (hour < 12) return "Bom dia";
    if (hour < 18) return "Boa tarde";
    return "Boa noite";
  } catch {
    return "Olá";
  }
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [chartWindow, setChartWindow] = useState<"14d" | "30d" | "6m">("14d");
  const [seriesFilter, setSeriesFilter] = useState<"all" | "presential" | "online" | "package">("all");
  const pageRef = useRef<HTMLDivElement>(null);
  const kpiGridRef = useRef<HTMLDivElement>(null);
  const isDashboardReady = !isLoading && Boolean(data);

  useGSAP(
    () => {
      if (!isDashboardReady || !pageRef.current) return;

      if (isReducedMotion()) {
        gsap.set(pageRef.current, { clearProps: "opacity,transform" });
        if (kpiGridRef.current) {
          gsap.set(kpiGridRef.current.children, { clearProps: "opacity,transform" });
        }
        return;
      }

      animatePageEnter(pageRef.current);
      if (kpiGridRef.current) {
        animateKpiEntrance(kpiGridRef.current.children);
      }

      const sections = pageRef.current.querySelectorAll("[data-dashboard-section]");
      if (sections.length > 0) {
        gsap.killTweensOf(sections);
        gsap.fromTo(
          sections,
          { opacity: 0, y: 10 },
          {
            opacity: 1,
            y: 0,
            duration: 0.22,
            stagger: 0.045,
            delay: 0.03,
            ease: "power2.out",
            overwrite: "auto",
            clearProps: "opacity,transform",
          }
        );
      }
    },
    { scope: pageRef, dependencies: [isDashboardReady] }
  );

  useEffect(() => {
    let active = true;
    fetch("/api/admin/dashboard-stats")
      .then((res) => {
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) {
            window.location.href = "/login";
            return null;
          }
          throw new Error("Erro de autenticação");
        }
        return res.json();
      })
      .then((d) => {
        if (!active) return;
        if (d && !d.error) {
          setData(d);
          setIsLoading(false);
        }
      })
      .catch((e) => {
        if (!active) return;
        console.error(e);
        setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (isLoading || !data) {
    return (
      <div key="dashboard-skeleton" className="space-y-4 sm:space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2 animate-pulse">
            <div className="h-4 w-32 bg-[#E5E5E5] dark:bg-[#202020] rounded-lg" />
            <div className="h-8 w-56 sm:w-64 bg-[#E5E5E5] dark:bg-[#242424] rounded-xl" />
            <div className="h-4 w-full max-w-xs sm:w-80 bg-[#E5E5E5] dark:bg-[#202020] rounded-lg" />
          </div>
          <div className="grid grid-cols-2 sm:flex gap-2 w-full sm:w-auto animate-pulse">
            <div className="h-10 sm:w-36 bg-[#E5E5E5] dark:bg-[#242424] rounded-xl" />
            <div className="h-10 sm:w-36 bg-[#E5E5E5] dark:bg-[#242424] rounded-xl" />
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 sm:h-36 bg-white dark:bg-[#1A1A1A] border border-[#E5E5E5] dark:border-[#2C2C2C] rounded-2xl p-3.5 sm:p-5"
            />
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-pulse">
          <div className="lg:col-span-8 h-72 sm:h-80 bg-white dark:bg-[#1A1A1A] border border-[#E5E5E5] dark:border-[#2C2C2C] rounded-2xl" />
          <div className="lg:col-span-4 h-72 sm:h-80 bg-white dark:bg-[#1A1A1A] border border-[#E5E5E5] dark:border-[#2C2C2C] rounded-2xl" />
        </div>
      </div>
    );
  }

  const todayCount = data?.todayAppointments?.length ?? 0;
  const firstName = (data.adminDisplayName || "Profissional").split(" ")[0];
  const monthSummary = data.analytics?.monthSummary;
  const todaySummary = data.analytics?.todaySummary;
  const sparklines = data.analytics?.sparklines;

  const rawBuckets: PerformanceBucket[] =
    chartWindow === "6m"
      ? data.analytics?.performanceSeries.months6 || []
      : chartWindow === "30d"
      ? data.analytics?.performanceSeries.days30 || []
      : (data.analytics?.performanceSeries.days30 || []).slice(-14);

  const pickBucketValue = (b: PerformanceBucket): number => {
    if (seriesFilter === "presential") return b.presentialCents;
    if (seriesFilter === "online") return b.onlineCents;
    if (seriesFilter === "package") return b.packageCents;
    return b.totalCents;
  };

  const chartData = rawBuckets.map((b, idx) => ({
    key: b.dateKey || b.monthKey || String(idx),
    label: b.label,
    valueCents: pickBucketValue(b),
    secondaryValueCents: seriesFilter === "all" ? b.simulatedCents : 0,
    count: b.sessionsCount,
    countLabel: b.sessionsCount === 1 ? "sessão" : "sessões",
  }));

  const windowTotalCents = chartData.reduce((sum, item) => sum + item.valueCents, 0);
  const windowSessionsTotal = chartData.reduce((sum, item) => sum + (item.count || 0), 0);
  const activeBuckets = chartData.filter((d) => d.valueCents > 0);
  const avgBucketCents =
    activeBuckets.length > 0 ? Math.round(windowTotalCents / activeBuckets.length) : 0;
  const bestBucket = chartData.reduce<{ label: string; valueCents: number }>(
    (best, cur) => (cur.valueCents > best.valueCents ? { label: cur.label, valueCents: cur.valueCents } : best),
    { label: "—", valueCents: 0 }
  );

  const revenueDeltaPct = monthSummary?.revenueDeltaPct ?? 0;
  const hasPrevRevenue = (monthSummary?.prevMonthRealCents ?? 0) > 0;

  // Princípio de Pareto (80/20): identifica o próximo atendimento ativo para acesso em 1 clique
  const nowMs = Date.now();
  const nextActiveToday = (data.todayAppointments || []).find(
    (a) =>
      a.status !== "CANCELLED" &&
      a.status !== "LATE_CANCELLED" &&
      a.status !== "COMPLETED" &&
      new Date(a.endAt).getTime() >= nowMs
  );
  const nextSpotlightAppt =
    nextActiveToday ||
    (data.nextAppointments || []).find(
      (a) => a.status !== "CANCELLED" && a.status !== "LATE_CANCELLED" && a.status !== "COMPLETED"
    ) ||
    null;
  const isSpotlightToday = Boolean(nextActiveToday);

  return (
    <div key="dashboard-ready" ref={pageRef} className="space-y-4 sm:space-y-5">
      {/* ================= 1. GREETING & PAGE HEADER ================= */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#737373] dark:text-[#8C8C8C]">
            {getTimeGreeting(data.timezone)}, {firstName}
          </p>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
            Painel do Consultório
          </h1>
          <p className="text-xs sm:text-sm text-[#525252] dark:text-[#A6A6A6] leading-relaxed">
            {todayCount} {todayCount === 1 ? "atendimento hoje" : "atendimentos hoje"} ·{" "}
            {data.pendingPaymentsCount} recebimento(s) pendente(s) · {data.activePatientsCount}{" "}
            paciente(s) ativo(s)
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5 w-full sm:w-auto">
          <Link href="/admin/financeiro" className="w-full sm:w-auto">
            <Button
              variant="outline"
              size="md"
              className="w-full sm:w-auto gap-1.5 sm:gap-2 px-2 sm:px-4 text-[11px] sm:text-sm min-h-[42px] sm:min-h-0 justify-center whitespace-nowrap shadow-2xs"
            >
              <BarChart3 className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-current shrink-0" />
              <span>Relatório Financeiro</span>
            </Button>
          </Link>
          <Link href="/admin/agenda" className="w-full sm:w-auto">
            <Button
              size="md"
              className="w-full sm:w-auto gap-1.5 sm:gap-2 px-2 sm:px-4 text-[11px] sm:text-sm min-h-[42px] sm:min-h-0 justify-center whitespace-nowrap shadow-sm"
            >
              <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-current shrink-0" />
              <span>Novo Agendamento</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* ================= PRÓXIMO ATENDIMENTO EM 1 CLIQUE (PRINCÍPIO DE PARETO 80/20) ================= */}
      {nextSpotlightAppt && (
        <div className="rounded-2xl border border-[var(--primary)]/30 bg-white dark:bg-[#191919] px-4 py-3.5 sm:px-5 sm:py-4 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3.5">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-[var(--primary)]/12 text-[var(--primary)] border border-[var(--primary)]/20 flex items-center justify-center shrink-0">
              <Clock className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-semibold text-[var(--primary)]">
                  {isSpotlightToday ? "Próximo atendimento de hoje" : "Próximo atendimento na agenda"}
                </span>
                <span className="text-[11px] font-mono tabular-nums text-[#525252] dark:text-[#A6A6A6]">
                  {isSpotlightToday
                    ? `${formatTime(nextSpotlightAppt.startAt, data.timezone)} às ${formatTime(nextSpotlightAppt.endAt, data.timezone)}`
                    : `${formatDate(nextSpotlightAppt.startAt, data.timezone)} · ${formatTime(nextSpotlightAppt.startAt, data.timezone)}`}
                </span>
              </div>
              <p className="text-sm font-semibold text-[#171717] dark:text-[#F5F5F5] truncate mt-0.5">
                {nextSpotlightAppt.patient.fullName}{" "}
                <span className="font-normal text-[#737373] dark:text-[#A6A6A6]">
                  — {nextSpotlightAppt.service.name} ({nextSpotlightAppt.modality === "PRESENTIAL" ? "Presencial" : "Online"})
                </span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
            {"meetingUrlSnapshot" in nextSpotlightAppt &&
            typeof nextSpotlightAppt.meetingUrlSnapshot === "string" &&
            resolveMeetingEntryHref(nextSpotlightAppt.meetingUrlSnapshot) ? (
              <a
                href={resolveMeetingEntryHref(nextSpotlightAppt.meetingUrlSnapshot)!}
                target="_blank"
                rel="noreferrer"
                className="w-full sm:w-auto"
              >
                <Button size="sm" className="w-full sm:w-auto gap-1.5 text-xs justify-center">
                  <Video className="h-3.5 w-3.5" />
                  <span>Abrir Teleconsulta</span>
                </Button>
              </a>
            ) : (
              <Link href="/admin/agenda" className="w-full sm:w-auto">
                <Button size="sm" className="w-full sm:w-auto gap-1.5 text-xs justify-center">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>Ver na Agenda</span>
                </Button>
              </Link>
            )}
            <Link href="/admin/prontuarios" className="w-full sm:w-auto">
              <Button variant="outline" size="sm" className="w-full sm:w-auto gap-1.5 text-xs justify-center">
                <span>Prontuários</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      )}

      {/* ================= 2. BENTO KPI ROW (4 CARDS) ================= */}
      <div ref={kpiGridRef} className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        {/* Card 1 — Receita deste Mês (Card Hero em Laranja/Tema) */}
        <div
          className="relative overflow-hidden rounded-2xl p-3.5 sm:p-5 bg-[var(--button-bg,#CA4C0A)] text-white shadow-md flex min-w-0 flex-col justify-between min-h-[120px] sm:min-h-[146px]"
          style={{
            background:
              "linear-gradient(135deg, var(--button-bg, #CA4C0A) 0%, var(--primary, #EA580C) 100%)",
          }}
        >
          <div
            className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/15 blur-xl"
            aria-hidden="true"
          />
          <div className="relative z-10 flex items-center justify-between gap-1.5 sm:gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-white/95 leading-tight">
              Receita deste Mês
            </span>
            <div className="h-7 w-7 sm:h-8 sm:w-8 rounded-xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0">
              <DollarSign className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-white" />
            </div>
          </div>

          <div className="relative z-10 mt-1.5 sm:mt-2">
            <div className="font-heading text-lg sm:text-2xl xl:text-3xl font-bold tracking-tight tabular-nums leading-tight [overflow-wrap:anywhere] text-white">
              {formatBRL(data.revenueMonth.realCents)}
            </div>
            <div className="mt-2 sm:mt-2.5 flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-[11px] font-semibold text-white">
                {revenueDeltaPct >= 0 ? (
                  <TrendingUp className="h-3 w-3 shrink-0" />
                ) : (
                  <TrendingDown className="h-3 w-3 shrink-0" />
                )}
                {hasPrevRevenue
                  ? `${revenueDeltaPct >= 0 ? "+" : ""}${revenueDeltaPct}% vs mês ant.`
                  : "Receita confirmada"}
              </span>
              {data.revenueMonth.simulatedCents > 0 && (
                <span className="text-[10px] sm:text-[11px] text-white/90 font-medium">
                  +{formatBRL(data.revenueMonth.simulatedCents)} simulado
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Card 2 — Atendimentos Hoje */}
        <Card className="bg-white dark:bg-[#1A1A1A] border-[#E5E5E5] dark:border-[#2C2C2C] flex min-w-0 flex-col justify-between min-h-[120px] sm:min-h-[146px] p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1.5 sm:gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-[#525252] dark:text-[#A6A6A6] leading-tight">
              Atendimentos Hoje
            </span>
            <div className="h-7 w-7 sm:h-8 sm:w-8 rounded-xl bg-[var(--primary)]/10 text-[var(--button-outline-fg,var(--primary))] dark:bg-[#242424] dark:text-[#D0D0D0] dark:border dark:border-[#333333] flex items-center justify-center shrink-0">
              <CalendarCheck className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
          </div>

          <div className="mt-1.5 sm:mt-2 grid min-w-0 grid-cols-1 items-end sm:grid-cols-[minmax(0,max-content)_minmax(0,1fr)] sm:gap-3">
            <div className="font-heading text-lg sm:text-2xl xl:text-3xl font-bold tracking-tight tabular-nums leading-tight [overflow-wrap:anywhere] text-[#171717] dark:text-[#F5F5F5]">
              {todayCount}
            </div>
            <div className="hidden min-w-0 w-full max-w-20 justify-self-end sm:block xl:max-w-24">
              <MiniSparkline values={sparklines?.appointments7d || [0, todayCount]} height={34} />
            </div>
          </div>

          <p className="mt-1.5 sm:mt-2 text-[11px] sm:text-xs text-[#737373] dark:text-[#8C8C8C] flex items-center gap-1.5 leading-tight">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
            <span className="line-clamp-2">
              {todayCount === 0
                ? "Agenda livre para hoje"
                : `${todaySummary?.online ?? 0} online · ${todaySummary?.presential ?? 0} presencial`}
            </span>
          </p>
        </Card>

        {/* Card 3 — Pacientes Cadastrados */}
        <Card className="bg-white dark:bg-[#1A1A1A] border-[#E5E5E5] dark:border-[#2C2C2C] flex min-w-0 flex-col justify-between min-h-[120px] sm:min-h-[146px] p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1.5 sm:gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-[#525252] dark:text-[#A6A6A6] leading-tight">
              Pacientes Cadastrados
            </span>
            <div className="h-7 w-7 sm:h-8 sm:w-8 rounded-xl bg-[var(--primary)]/10 text-[var(--button-outline-fg,var(--primary))] dark:bg-[#242424] dark:text-[#D0D0D0] dark:border dark:border-[#333333] flex items-center justify-center shrink-0">
              <Users className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
          </div>

          <div className="mt-1.5 sm:mt-2 grid min-w-0 grid-cols-1 items-end sm:grid-cols-[minmax(0,max-content)_minmax(0,1fr)] sm:gap-3">
            <div className="font-heading text-lg sm:text-2xl xl:text-3xl font-bold tracking-tight tabular-nums leading-tight [overflow-wrap:anywhere] text-[#171717] dark:text-[#F5F5F5]">
              {data?.activePatientsCount ?? 0}
            </div>
            <div className="hidden min-w-0 w-full max-w-20 justify-self-end sm:block xl:max-w-24">
              <MiniSparkline
                values={sparklines?.patients7d || [0, 0]}
                color="#10B981"
                height={34}
              />
            </div>
          </div>

          <p className="mt-1.5 sm:mt-2 text-[11px] sm:text-xs text-[#737373] dark:text-[#8C8C8C] leading-tight">
            {data?.pendingApprovalsCount && data.pendingApprovalsCount > 0 ? (
              <span className="text-amber-600 dark:text-amber-400 font-medium">
                {data.pendingApprovalsCount} alteração(ões) pendente(s)
              </span>
            ) : (
              <span>
                {monthSummary?.patientsLast30
                  ? `+${monthSummary.patientsLast30} nos últimos 30 dias`
                  : "Base ativa e atualizada"}
              </span>
            )}
          </p>
        </Card>

        {/* Card 4 — Recebimentos Pendentes */}
        <Card className="bg-white dark:bg-[#1A1A1A] border-[#E5E5E5] dark:border-[#2C2C2C] flex min-w-0 flex-col justify-between min-h-[120px] sm:min-h-[146px] p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1.5 sm:gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-[#525252] dark:text-[#A6A6A6] leading-tight">
              Recebimentos Pendentes
            </span>
            <div className="h-7 w-7 sm:h-8 sm:w-8 rounded-xl bg-amber-500/10 text-amber-600 dark:bg-[#242424] dark:text-amber-400 dark:border dark:border-[#333333] flex items-center justify-center shrink-0">
              <Clock className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
          </div>

          <div className="mt-1.5 sm:mt-2 grid min-w-0 grid-cols-1 items-end sm:grid-cols-[minmax(0,max-content)_minmax(0,1fr)] sm:gap-3">
            <div className="font-heading text-lg sm:text-2xl xl:text-3xl font-bold tracking-tight tabular-nums leading-tight [overflow-wrap:anywhere] text-[#171717] dark:text-[#F5F5F5]">
              {formatBRL(data?.pendingBalanceCents ?? 0)}
            </div>
            <div className="hidden min-w-0 w-full max-w-20 justify-self-end sm:block xl:max-w-24">
              <MiniSparkline
                values={sparklines?.pending7d || [0, 0]}
                color="#F59E0B"
                height={34}
              />
            </div>
          </div>

          <p className="mt-1.5 sm:mt-2 text-[11px] sm:text-xs text-[#737373] dark:text-[#8C8C8C] leading-tight">
            {data?.pendingPaymentsCount ?? 0} pagamento(s) a confirmar
          </p>
        </Card>
      </div>

      {/* ================= 3. PRINCIPAL BENTO (8 COLS CHART + AGENDA | 4 COLS WIDGETS) ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start lg:items-stretch">
        {/* Coluna Principal (8 cols — largura original do gráfico e agenda) */}
        <div data-dashboard-section className="lg:col-span-8 space-y-5">
          {/* Gráfico Lollipop Interativo "Desempenho & Receita" */}
          <Card className="bg-white dark:bg-[#1A1A1A] border-[#E5E5E5] dark:border-[#2C2C2C] p-4 sm:p-5 flex flex-col">
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <h2 className="font-heading text-base sm:text-lg font-bold text-[#171717] dark:text-[#F5F5F5]">
                    Desempenho &amp; Receita
                  </h2>
                  <p className="text-xs text-[#737373] dark:text-[#8C8C8C] mt-0.5">
                    Evolução dos recebimentos confirmados reais frente à média do período
                  </p>
                </div>

                {/* Seletor de Período */}
                <HorizontalSubnav fitMobile aria-label="Período do gráfico de receitas" activeValue={chartWindow} className="self-start">
                  {[
                    { id: "14d" as const, label: "14 dias" },
                    { id: "30d" as const, label: "30 dias" },
                    { id: "6m" as const, label: "6 meses" },
                  ].map((opt) => {
                    const active = chartWindow === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setChartWindow(opt.id)}
                        aria-pressed={active}
                        className={`px-2 sm:px-3 py-1.5 rounded-lg text-xs font-heading font-semibold transition-all cursor-pointer whitespace-nowrap text-center ${
                          active
                            ? "bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#ffffff)] shadow-2xs"
                            : "bg-white text-[var(--button-outline-fg,var(--button-bg,var(--primary)))] hover:bg-[var(--primary)]/[0.04] dark:bg-transparent dark:text-[#A6A6A6] dark:hover:text-[#F5F5F5] dark:hover:bg-[#242424]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </HorizontalSubnav>
              </div>

              {/* Resumo Numérico do Recorte */}
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-baseline gap-x-6 sm:gap-x-8 gap-y-2.5 pt-0.5">
                <div>
                  <span className="block text-[11px] text-[#737373] dark:text-[#8C8C8C]">
                    Total no período
                  </span>
                  <span className="font-heading text-xl sm:text-2xl xl:text-3xl font-bold tracking-tight tabular-nums whitespace-nowrap text-[#171717] dark:text-[#F5F5F5]">
                    {formatBRL(windowTotalCents)}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-[#737373] dark:text-[#8C8C8C]">
                    Média por ponto ativo
                  </span>
                  <span className="font-heading text-sm font-bold tabular-nums whitespace-nowrap text-[#171717] dark:text-[#F5F5F5]">
                    {formatBRL(avgBucketCents)}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-[#737373] dark:text-[#8C8C8C]">
                    Melhor {chartWindow === "6m" ? "mês" : "dia"}
                  </span>
                  <span className="font-heading text-sm font-bold tabular-nums text-[#171717] dark:text-[#F5F5F5]">
                    {bestBucket.valueCents > 0
                      ? `${formatBRL(bestBucket.valueCents)} · ${bestBucket.label}`
                      : "—"}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-[#737373] dark:text-[#8C8C8C]">
                    Sessões no período
                  </span>
                  <span className="font-heading text-sm font-bold tabular-nums text-[#171717] dark:text-[#F5F5F5]">
                    {windowSessionsTotal}
                  </span>
                </div>
              </div>

              {/* Filtros de Série */}
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: "all" as const, label: "Todos", dot: "var(--primary, #EA580C)" },
                  { id: "presential" as const, label: "Presencial", dot: "#10B981" },
                  { id: "online" as const, label: "Teleconsulta", dot: "#3B82F6" },
                  { id: "package" as const, label: "Pacotes", dot: "#F59E0B" },
                ].map((s) => {
                  const active = seriesFilter === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSeriesFilter(s.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                        active
                          ? "bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#ffffff)] border-transparent font-semibold shadow-2xs"
                          : "bg-white text-[var(--button-outline-fg,var(--button-bg,var(--primary)))] border-[var(--primary)]/25 hover:border-[var(--primary)]/50 hover:bg-[var(--primary)]/[0.04] dark:bg-[#141414] dark:text-[#CCCCCC] dark:border-[#2C2C2C] dark:hover:bg-[#242424]"
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: active ? "#FFFFFF" : s.dot }}
                      />
                      <span>{s.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3">
              <LollipopPerformanceChart
                data={chartData}
                height={240}
                targetLabel="Média"
                secondarySeriesLabel={seriesFilter === "all" ? "Simulado" : undefined}
                emptyMessage="Nenhuma receita real confirmada neste recorte temporal."
              />
            </div>
          </Card>

          {/* Agenda de Hoje */}
          <Card className="bg-white dark:bg-[#1A1A1A] border-[#E5E5E5] dark:border-[#2C2C2C]">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:p-6 border-b border-[#E5E5E5] dark:border-[#2C2C2C]">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-lg">Agenda de Hoje</CardTitle>
                  <Badge variant="default" size="sm">
                    {todayCount} {todayCount === 1 ? "sessão" : "sessões"}
                  </Badge>
                </div>
                <CardDescription className="mt-1">
                  {formatDate(new Date(), data.timezone)} — Consultas marcadas para o dia
                </CardDescription>
              </div>

              <Link href="/admin/agenda" className="w-full sm:w-auto">
                <Button variant="outline" size="sm" className="w-full sm:w-auto justify-center text-xs gap-1.5">
                  <span>Ver Calendário Completo</span>
                  <ArrowRight className="h-3.5 w-3.5 text-current" />
                </Button>
              </Link>
            </CardHeader>

            <CardContent className="p-4 sm:p-6">
              {data?.todayAppointments && data.todayAppointments.length > 0 ? (
                <div className="divide-y divide-[#E5E5E5] dark:divide-[#2C2C2C]">
                  {data.todayAppointments.map((appt) => {
                    const isConfirmed = appt.status === "CONFIRMED";
                    const isCompleted = appt.status === "COMPLETED";

                    return (
                      <div
                        key={appt.id}
                        className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F8F8F8] dark:hover:bg-[#242424]/50 p-2 rounded-xl transition-colors"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-[var(--primary)]/10 text-[var(--button-outline-fg,var(--primary))] dark:bg-[#242424] dark:text-[#FFFFFF] font-mono text-xs sm:text-sm font-bold text-center shrink-0 border border-[var(--primary)]/20 dark:border-[#333333] tabular-nums">
                            {formatTime(appt.startAt, data.timezone)}
                          </div>
                          <div className="min-w-0">
                            <h4 className="font-heading font-semibold text-sm text-[#171717] dark:text-[#F5F5F5] truncate">
                              {appt.patient.fullName}
                            </h4>
                            <p className="text-xs text-[#525252] dark:text-[#A6A6A6] mt-0.5 break-words">
                              {appt.service.name} • {appt.service.durationMinutes} min •{" "}
                              <span className="font-medium text-[#171717] dark:text-[#F5F5F5]">
                                {appt.modality === "ONLINE" ? "Teleconsulta" : "Presencial"}
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 w-full sm:w-auto sm:self-center shrink-0">
                          <Badge
                            variant={
                              isConfirmed
                                ? "success"
                                : isCompleted
                                ? "default"
                                : "warning"
                            }
                          >
                            {formatAppointmentStatus(appt.status)}
                          </Badge>

                          {appt.modality !== "PRESENTIAL" &&
                            resolveMeetingEntryHref(appt.meetingUrlSnapshot) && (
                              <Link
                                href={resolveMeetingEntryHref(appt.meetingUrlSnapshot)!}
                                target="_blank"
                              >
                                <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs">
                                  <Video className="h-3.5 w-3.5 text-current" />
                                  <span>Entrar na Sessão</span>
                                </Button>
                              </Link>
                            )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <EmptyState
                  icon={<CalendarCheck className="h-6 w-6 text-[var(--primary)]" />}
                  title="Nenhum atendimento agendado para hoje"
                  description="Aproveite para revisar prontuários, cadastros ou planejar seus horários na agenda."
                  action={{
                    label: "Abrir Calendário",
                    href: "/admin/agenda",
                    icon: <Calendar className="h-4 w-4" />,
                  }}
                  className="py-8"
                />
              )}
            </CardContent>
          </Card>

          {/* Próximas Consultas */}
          <Card className="bg-white dark:bg-[#1A1A1A] border-[#E5E5E5] dark:border-[#2C2C2C]">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-4 sm:p-6 border-b border-[#E5E5E5] dark:border-[#2C2C2C]">
              <div>
                <CardTitle className="text-base sm:text-lg">Próximos Atendimentos</CardTitle>
                <CardDescription className="mt-0.5">
                  Próximas sessões confirmadas na semana
                </CardDescription>
              </div>
              <Link href="/admin/agenda" className="w-full sm:w-auto">
                <Button variant="ghost" size="sm" className="w-full sm:w-auto justify-center text-xs gap-1">
                  <span>Ver Todos</span>
                  <ArrowRight className="h-3.5 w-3.5 text-current" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="p-4 sm:p-6">
              {data?.nextAppointments && data.nextAppointments.length > 0 ? (
                <div className="divide-y divide-[#E5E5E5] dark:divide-[#2C2C2C]">
                  {data.nextAppointments.map((appt) => (
                    <div
                      key={appt.id}
                      className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-4 text-sm hover:bg-[#F8F8F8] dark:hover:bg-[#242424]/50 p-2 rounded-xl transition-colors"
                    >
                      <div className="min-w-0">
                        <span className="font-heading font-semibold text-[#171717] dark:text-[#F5F5F5] block truncate">
                          {appt.patient.fullName}
                        </span>
                        <span className="text-xs text-[#737373] dark:text-[#A6A6A6] block mt-0.5 break-words">
                          {appt.service.name} • {appt.service.durationMinutes} min
                        </span>
                      </div>
                      <div className="text-left sm:text-right shrink-0">
                        <span className="text-xs font-heading font-semibold tabular-nums text-[#171717] dark:text-[#F5F5F5] block">
                          {formatDate(appt.startAt, data.timezone)} às{" "}
                          {formatTime(appt.startAt, data.timezone)}
                        </span>
                        <span className="text-[11px] text-[#737373] dark:text-[#8C8C8C]">
                          {appt.modality === "ONLINE" ? "Teleconsulta" : "Presencial"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#737373] dark:text-[#8C8C8C] py-6 text-center">
                  Nenhum atendimento futuro cadastrado para os próximos dias.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Coluna Lateral Operacional (4 cols) */}
        <div data-dashboard-section className="lg:col-span-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-4 sm:gap-5 items-start">
          {/* Ações Rápidas */}
          <Card className="bg-white dark:bg-[#1A1A1A] border-[#E5E5E5] dark:border-[#2C2C2C]">
            <CardHeader className="pb-3 p-5 border-b border-[#E5E5E5] dark:border-[#2C2C2C]">
              <CardTitle className="text-base">Ações Rápidas</CardTitle>
              <CardDescription>Atalhos operacionais diários</CardDescription>
            </CardHeader>
            <CardContent className="p-5 space-y-2.5">
              <Link href="/admin/agenda" className="block">
                <Button variant="outline" className="w-full justify-start gap-2.5 text-xs rounded-xl h-10">
                  <Calendar className="h-4 w-4 text-current" />
                  <span>Gerenciar Grade &amp; Agenda</span>
                </Button>
              </Link>
              <Link href="/admin/pacientes" className="block">
                <Button variant="outline" className="w-full justify-start gap-2.5 text-xs rounded-xl h-10">
                  <Users className="h-4 w-4 text-current" />
                  <span>Cadastrar Novo Paciente</span>
                </Button>
              </Link>
              <Link href="/admin/financeiro" className="block">
                <Button variant="outline" className="w-full justify-start gap-2.5 text-xs rounded-xl h-10">
                  <DollarSign className="h-4 w-4 text-current" />
                  <span>Confirmar Recebimentos</span>
                </Button>
              </Link>
              <Link href="/" target="_blank" className="block" title="Visualizar Site público em nova aba">
                <Button variant="outline" className="w-full justify-start gap-2.5 text-xs rounded-xl h-10">
                  <Globe className="h-4 w-4 text-current" />
                  <span>Visualizar Site</span>
                </Button>
              </Link>
            </CardContent>
          </Card>

          {/* Envios de Mensagens */}
          <Card
            className={`bg-white dark:bg-[#1A1A1A] ${
              data?.messageDeliveryStats?.hasFailures
                ? "border-amber-500/40 dark:border-amber-500/30"
                : "border-[#E5E5E5] dark:border-[#2C2C2C]"
            }`}
          >
            <CardHeader className="pb-3 p-5 border-b border-[#E5E5E5] dark:border-[#2C2C2C]">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <span>Envios de Mensagens</span>
                    {data?.messageDeliveryStats?.hasFailures && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                        <AlertTriangle className="h-3 w-3" />
                        {data.messageDeliveryStats.failed} falha(s)
                      </span>
                    )}
                  </CardTitle>
                  <CardDescription className="text-xs mt-0.5">Últimos 7 dias</CardDescription>
                </div>
                <div className="h-8 w-8 rounded-xl bg-[var(--primary)]/10 text-[var(--button-outline-fg,var(--primary))] dark:bg-[#242424] dark:text-[#D0D0D0] dark:border dark:border-[#333333] flex items-center justify-center shrink-0">
                  <Mail className="h-4 w-4" />
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-5 space-y-3">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C]">
                  <span className="text-[#737373] dark:text-[#8C8C8C] block text-[11px]">
                    Tentativas
                  </span>
                  <span className="font-heading font-bold text-base tabular-nums text-[#171717] dark:text-[#F5F5F5]">
                    {data?.messageDeliveryStats?.totalAttempts ?? 0}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C]">
                  <span className="text-[#737373] dark:text-[#8C8C8C] block text-[11px]">
                    Aceitos (SMTP)
                  </span>
                  <span className="font-heading font-bold text-base tabular-nums text-blue-600 dark:text-[#D0D0D0]">
                    {data?.messageDeliveryStats?.accepted ?? 0}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C]">
                  <span className="text-[#737373] dark:text-[#8C8C8C] block text-[11px]">
                    Entregues
                  </span>
                  <span className="font-heading font-bold text-base tabular-nums text-emerald-600 dark:text-emerald-400">
                    {data?.messageDeliveryStats?.delivered ?? 0}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C]">
                  <span className="text-[#737373] dark:text-[#8C8C8C] block text-[11px]">
                    Falhas
                  </span>
                  <span
                    className={`font-heading font-bold text-base tabular-nums ${
                      (data?.messageDeliveryStats?.failed ?? 0) > 0
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-[#171717] dark:text-[#F5F5F5]"
                    }`}
                  >
                    {data?.messageDeliveryStats?.failed ?? 0}
                  </span>
                </div>
              </div>

              {(data?.messageDeliveryStats?.pending ?? 0) > 0 && (
                <div className="flex justify-between text-xs pt-1">
                  <span className="text-[#737373] dark:text-[#A6A6A6]">
                    Em fila / processamento:
                  </span>
                  <span className="font-medium text-amber-600 dark:text-amber-400">
                    {data?.messageDeliveryStats?.pending}
                  </span>
                </div>
              )}

              <div className="pt-2 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
                <Link
                  href="/admin/lembretes/registros"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--button-outline-fg,var(--primary))] dark:text-[var(--primary)] hover:underline"
                >
                  <span>Ver registros detalhados</span>
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </CardContent>
          </Card>

          {/* Armazenamento Local */}
          <Card className="bg-white dark:bg-[#1A1A1A] border-[#E5E5E5] dark:border-[#2C2C2C]">
            <CardHeader className="pb-3 p-5 border-b border-[#E5E5E5] dark:border-[#2C2C2C]">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Armazenamento Local</CardTitle>
                <div className="h-8 w-8 rounded-xl bg-[var(--primary)]/10 text-[var(--button-outline-fg,var(--primary))] dark:bg-[#242424] dark:text-[#D0D0D0] dark:border dark:border-[#333333] flex items-center justify-center">
                  <HardDrive className="h-4 w-4" />
                </div>
              </div>
              <CardDescription>Documentos e prontuários protegidos</CardDescription>
            </CardHeader>
            <CardContent className="p-5 space-y-3">
              <div className="flex justify-between text-xs sm:text-sm">
                <span className="text-[#737373] dark:text-[#A6A6A6]">Total de Arquivos:</span>
                <span className="font-heading font-semibold tabular-nums text-[#171717] dark:text-[#F5F5F5]">
                  {data?.storage?.fileCount ?? 0}
                </span>
              </div>
              <div className="flex justify-between text-xs sm:text-sm">
                <span className="text-[#737373] dark:text-[#A6A6A6]">Espaço Ocupado:</span>
                <span className="font-heading font-semibold tabular-nums text-[#171717] dark:text-[#F5F5F5]">
                  {((data?.storage?.totalBytes ?? 0) / (1024 * 1024)).toFixed(2)} MB
                </span>
              </div>
              <p className="text-[11px] text-[#737373] dark:text-[#8C8C8C] pt-2.5 border-t border-[#E5E5E5] dark:border-[#2C2C2C] leading-relaxed">
                Sem cotas artificiais limitantes. Armazenamento persistente no servidor local.
              </p>
            </CardContent>
          </Card>

          {/* Últimas Atividades */}
          <Card className="bg-white dark:bg-[#1A1A1A] border-[#E5E5E5] dark:border-[#2C2C2C]">
            <CardHeader className="pb-3 p-5 border-b border-[#E5E5E5] dark:border-[#2C2C2C]">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Últimas Atividades</CardTitle>
                <div className="h-8 w-8 rounded-xl bg-[var(--primary)]/10 text-[var(--button-outline-fg,var(--primary))] dark:bg-[#242424] dark:text-[#D0D0D0] dark:border dark:border-[#333333] flex items-center justify-center">
                  <Activity className="h-4 w-4" />
                </div>
              </div>
              <CardDescription>Registro auditado de eventos</CardDescription>
            </CardHeader>
            <CardContent className="p-5">
              {data?.recentActivity && data.recentActivity.length > 0 ? (
                <div className="space-y-3 text-xs">
                  {data.recentActivity.map((act) => (
                    <div key={act.id} className="flex items-start gap-2.5">
                      <div className="h-2 w-2 rounded-full bg-[var(--primary)] mt-1.5 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-[#171717] dark:text-[#F5F5F5] truncate">
                          {formatActivityAction(act.action)}
                        </p>
                        <p className="text-[#737373] dark:text-[#8C8C8C] text-[10px]">
                          {formatDate(act.createdAt, data.timezone)} às{" "}
                          {formatTime(act.createdAt, data.timezone)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#737373] dark:text-[#8C8C8C] py-4 text-center">
                  Nenhuma atividade registrada recentemente.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
