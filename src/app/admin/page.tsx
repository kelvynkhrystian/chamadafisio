"use client";

import { OverviewPeriodFilter } from "@/components/admin/overview-controls";
import { MiniSparkline } from "@/components/admin/analytics-charts";
import { OVERVIEW_PERIOD_OPTIONS, selectOverviewPoints, type OverviewPeriod } from "@/lib/admin-overview-period";
import React, { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { gsap, isReducedMotion, useGSAP } from "@/lib/animation/gsap";
import {
  formatBRL,
  formatTime,
  formatDate,
  formatActivityAction,
  formatAppointmentStatus,
  cn,
} from "@/lib/utils";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import styles from "./dashboard.module.css";
import {
  Users,
  DollarSign,
  ArrowRight,
  HardDrive,
  CalendarCheck,
  Activity,
  Mail,
  AlertTriangle,
  XCircle,
} from "pulsoicon-react";

interface PerformanceBucket {
  totalCents: number;
  sessionsCount: number;
  cancelledCount: number;
}

interface DashboardData {
  timezone?: string;
  nextAppointments: Array<{
    id: string;
    patientId: string;
    startAt: string;
    endAt: string;
    modality: string;
    status: string;
    patient: { fullName: string; phone: string };
    service: { name: string; durationMinutes: number };
  }>;
  activePatientsCount: number;
  todayAppointments?: Array<{ id: string }>;
  pendingPaymentsCount: number;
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
    sparklines?: { patients7d: number[] };
    performanceSeries: {
      days30: PerformanceBucket[];
      months6: PerformanceBucket[];
    };
  };
}

function DashboardMetric({ label, value, description, icon: Icon, sparkline, sparklineLabel, highlight }: {
  label: string;
  value: string | number;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  sparkline?: number[];
  sparklineLabel?: string;
  highlight?: "always" | "desktop";
}) {
  const sparklineValues = sparkline?.length === 1 ? [sparkline[0], sparkline[0]] : sparkline;

  return (
    <div data-dashboard-section="bottom" data-highlight={highlight} className={cn(
      styles.metric,
      "flex min-h-[108px] min-w-0 flex-col justify-between gap-2 rounded-2xl border border-[#E5E5E5] bg-white p-3.5 text-[var(--metric-fg,#171717)] dark:border-[#2C2C2C] dark:bg-[#1A1A1A] dark:text-[var(--metric-fg,#F5F5F5)] md:min-h-[122px] xl:px-5"
    )}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold leading-tight text-[var(--metric-fg,#555555)] dark:text-[var(--metric-fg,#B8B8B8)]">{label}</span>
        <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-xl [background-color:var(--metric-icon-bg,color-mix(in_srgb,var(--primary)_10%,transparent))] text-[var(--metric-fg,var(--primary-text,var(--primary)))] dark:text-[var(--metric-fg,#C5CEBF)] md:size-8">
          <Icon className="size-4" />
        </span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 break-words font-heading text-lg font-bold leading-tight tracking-tight tabular-nums md:text-2xl 2xl:text-[28px]">{value}</p>
        {sparklineValues && sparklineValues.length > 0 && (
          <div
            className="hidden max-w-[72px] min-w-0 flex-1 lg:block 2xl:max-w-24"
            role={sparklineLabel ? "img" : undefined}
            aria-label={sparklineLabel}
            title={sparklineLabel}
          >
            <MiniSparkline values={sparklineValues} color="var(--metric-line, var(--primary))" height={28} />
          </div>
        )}
      </div>
      <p className="text-[11px] leading-snug text-[var(--metric-fg,#666666)] dark:text-[var(--metric-fg,#A6A6A6)]">{description}</p>
    </div>
  );
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [period, setPeriod] = useState<OverviewPeriod>("30d");
  const pageRef = useRef<HTMLDivElement>(null);
  const isDashboardReady = !isLoading && Boolean(data);

  useGSAP(
    () => {
      if (!isDashboardReady || !pageRef.current || isReducedMotion()) return;

      const desktop = window.matchMedia("(min-width: 64rem)").matches;
      const sections = pageRef.current.querySelectorAll("[data-dashboard-section]");
      gsap.fromTo(
        sections,
        {
          opacity: 0,
          x: (_: number, section: HTMLElement) => {
            if (!desktop) return 0;
            const direction = section.dataset.dashboardSection;
            return direction === "left" ? -24 : direction === "right" ? 24 : 0;
          },
          y: (_: number, section: HTMLElement) => desktop && section.dataset.dashboardSection !== "bottom" ? 0 : 18,
        },
        {
          opacity: 1,
          x: 0,
          y: 0,
          duration: 0.48,
          stagger: 0.065,
          ease: "power3.out",
          clearProps: "opacity,transform",
        }
      );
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
        <div className="flex flex-col gap-4 animate-pulse lg:flex-row lg:justify-between">
          <div className="h-8 w-56 sm:w-64 bg-[#E5E5E5] dark:bg-[#242424] rounded-xl" />
          <div className="h-10 w-full max-w-md bg-[#E5E5E5] dark:bg-[#242424] rounded-xl lg:max-w-72" />
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-[108px] bg-white dark:bg-[#1A1A1A] border border-[#E5E5E5] dark:border-[#2C2C2C] rounded-2xl md:h-[122px]"
            />
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 animate-pulse lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="h-52 rounded-2xl border border-[#E5E5E5] bg-white dark:border-[#2C2C2C] dark:bg-[#1A1A1A]" />
          <div className="h-52 rounded-2xl border border-[#E5E5E5] bg-white dark:border-[#2C2C2C] dark:bg-[#1A1A1A]" />
        </div>
      </div>
    );
  }

  const points = selectOverviewPoints(
    period,
    data.analytics?.performanceSeries.days30 ?? [],
    data.analytics?.performanceSeries.months6 ?? []
  );
  const todayCount = data.todayAppointments?.length ?? 0;
  const revenue = points.map((point) => point.totalCents);
  const appointments = points.map((point) => point.sessionsCount);
  const cancellations = points.map((point) => point.cancelledCount ?? 0);
  const patientRegistrations = data.analytics?.sparklines?.patients7d;
  const newPatients = patientRegistrations?.reduce((total, value) => total + value, 0) ?? 0;

  return (
    <div key="dashboard-ready" ref={pageRef} className="space-y-4 sm:space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div data-dashboard-section="bottom">
          <h1 className="font-heading text-2xl font-bold tracking-tight sm:text-3xl">Painel do Consultório</h1>
          <p className="mt-1 text-xs text-[#555555] dark:text-[#A6A6A6] sm:text-sm">
            {todayCount} {todayCount === 1 ? "atendimento hoje" : "atendimentos hoje"} ·{" "}
            {data.pendingPaymentsCount} {data.pendingPaymentsCount === 1 ? "recebimento pendente" : "recebimentos pendentes"} ·{" "}
            {data.activePatientsCount} {data.activePatientsCount === 1 ? "paciente ativo" : "pacientes ativos"}
          </p>
        </div>
        <div data-dashboard-section="bottom" className="w-full lg:w-auto">
          <OverviewPeriodFilter value={period} periods={OVERVIEW_PERIOD_OPTIONS} onChange={setPeriod} appearance="buttons" />
        </div>
      </div>

      <div className="grid auto-rows-fr grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-4">
        <DashboardMetric
          label="Receitas"
          value={formatBRL(revenue.reduce((total, value) => total + value, 0))}
          description="Receita confirmada"
          icon={DollarSign}
          sparkline={revenue}
          highlight="always"
        />
        <DashboardMetric
          label="Pacientes ativos"
          value={data.activePatientsCount}
          description={newPatients === 1 ? "1 novo cadastro na semana" : `${newPatients} novos cadastros na semana`}
          icon={Users}
          sparkline={patientRegistrations}
          sparklineLabel="Novos cadastros de pacientes nos últimos 7 dias"
          highlight="desktop"
        />
        <DashboardMetric
          label="Atendimentos"
          value={appointments.reduce((total, value) => total + value, 0)}
          description={appointments.some((count) => count > 0) ? "Presenciais e online" : "Sem atendimentos no período"}
          icon={CalendarCheck}
          sparkline={appointments}
        />
        <DashboardMetric
          label="Cancelamentos"
          value={cancellations.reduce((total, value) => total + value, 0)}
          description="Inclui cancelamentos tardios"
          icon={XCircle}
          sparkline={cancellations}
          highlight="always"
        />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid min-w-0 gap-4 lg:grid-cols-2">
          {/* Próximas Consultas */}
          <Card data-dashboard-section="left" className="flex min-w-0 flex-col bg-white transition-none dark:bg-[#1A1A1A] border-[#E5E5E5] dark:border-[#2C2C2C] lg:col-span-2">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 sm:px-5 sm:py-3 border-b border-[#E5E5E5] dark:border-[#2C2C2C]">
              <div>
                <CardTitle className="text-center sm:text-left">Próximos Atendimentos</CardTitle>
              </div>
              <Link href="/admin/agenda" className="w-full sm:w-auto">
                <Button variant="ghost" size="sm" className="w-full sm:w-auto justify-center text-xs gap-1">
                  <span>Ver Todos</span>
                  <ArrowRight className="h-3.5 w-3.5 text-current" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col justify-center px-4 py-3 sm:px-5">
              {data?.nextAppointments && data.nextAppointments.length > 0 ? (
                <div className="divide-y divide-[#E5E5E5] dark:divide-[#2C2C2C]">
                  {data.nextAppointments.map((appt, index) => (
                    <Link
                      key={appt.id}
                      href={`/admin/pacientes/${appt.patientId}`}
                      className="flex items-center justify-between gap-2 rounded-xl px-2 py-2.5 text-sm transition-colors hover:bg-[#F8F8F8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] dark:hover:bg-[#242424]/50 sm:gap-4"
                    >
                      <div className="min-w-0">
                        {index === 0 && <span className="block text-[11px] font-semibold text-[var(--primary-text,var(--primary))] dark:text-[#C0C0C0]">Próximo atendimento</span>}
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
                          {formatAppointmentStatus(appt.status)}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#737373] dark:text-[#8C8C8C] py-4 text-center">
                  Nenhum atendimento futuro cadastrado para os próximos dias.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Envios de Mensagens */}
          <Card
            data-dashboard-section="left"
            className={`min-w-0 bg-white transition-none dark:bg-[#1A1A1A] ${
              data?.messageDeliveryStats?.hasFailures
                ? "border-amber-500/40 dark:border-amber-500/30"
                : "border-[#E5E5E5] dark:border-[#2C2C2C]"
            }`}
          >
            <CardHeader className="px-4 py-3 sm:px-5 sm:py-3 border-b border-[#E5E5E5] dark:border-[#2C2C2C]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex flex-wrap items-center gap-2 text-base">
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
            <CardContent className="space-y-3 px-4 py-3 sm:px-5">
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
          <Card data-dashboard-section="left" className="flex min-w-0 flex-col bg-white transition-none dark:bg-[#1A1A1A] border-[#E5E5E5] dark:border-[#2C2C2C]">
            <CardHeader className="px-4 py-3 sm:px-5 sm:py-3 border-b border-[#E5E5E5] dark:border-[#2C2C2C]">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base">Armazenamento Local</CardTitle>
                <div className="h-8 w-8 shrink-0 rounded-xl bg-[var(--primary)]/10 text-[var(--button-outline-fg,var(--primary))] dark:bg-[#242424] dark:text-[#D0D0D0] dark:border dark:border-[#333333] flex items-center justify-center">
                  <HardDrive className="h-4 w-4" />
                </div>
              </div>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col gap-3 px-4 py-3 sm:px-5">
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
              <div className="mt-auto border-t border-[#E5E5E5] pt-3 dark:border-[#2C2C2C]">
                <Link
                  href="/admin/arquivos"
                  className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-[var(--primary)]/25 px-3 text-xs font-semibold text-[var(--primary-text,var(--primary))] hover:bg-[var(--primary)]/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] dark:border-[#333333] dark:text-[#F5F5F5] dark:hover:bg-white/5"
                >
                  Ir para Backup
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Últimas Atividades */}
        <Card data-dashboard-section="right" className="min-w-0 bg-white transition-none dark:bg-[#1A1A1A] border-[#E5E5E5] dark:border-[#2C2C2C] lg:self-stretch">
          <CardHeader className="px-4 py-3 sm:px-5 sm:py-3 border-b border-[#E5E5E5] dark:border-[#2C2C2C]">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Últimas Atividades</CardTitle>
              <div className="h-8 w-8 rounded-xl bg-[var(--primary)]/10 text-[var(--button-outline-fg,var(--primary))] dark:bg-[#242424] dark:text-[#D0D0D0] dark:border dark:border-[#333333] flex items-center justify-center">
                <Activity className="h-4 w-4" />
              </div>
            </div>
          </CardHeader>
          <CardContent className="px-4 py-3 sm:px-5">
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
  );
}
