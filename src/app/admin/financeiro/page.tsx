"use client";

import React, { useEffect, useState } from "react";
import { formatBRL, formatDate, formatPaymentStatus, formatPaymentMethod, parseBrlToCents } from "@/lib/utils";
import { OverviewPeriodFilter } from "@/components/admin/overview-controls";
import { OVERVIEW_PERIOD_OPTIONS, selectOverviewPoints, type OverviewPeriod } from "@/lib/admin-overview-period";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { StepProgress } from "@/components/ui/step-progress";
import {
  MiniSparkline,
  PaymentMethodMetric,
  PaymentMethodsDonutChart,
  PaymentStatusMetric,
  RevenueSeriesPoint,
  StemPerformanceChart,
} from "@/components/analytics/financial-charts";
import {
  ArrowLeft,
  ArrowRight,
  DollarSign,
  Clock,
  CheckCircle2,
  RotateCcw,
  Receipt,
  TrendingUp,
} from "pulsoicon-react";

interface PaymentItem {
  id: string;
  amountCents: number;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED" | "REFUNDED";
  method: string;
  gatewayProvider?: string | null;
  gatewayPaymentId?: string | null;
  gatewayStatus?: string | null;
  isSimulated: boolean;
  confirmedAt?: string;
  createdAt: string;
  patient: {
    fullName: string;
    email: string;
    phone: string;
  };
  appointment?: {
    startAt: string;
    service: { name: string };
  };
  package?: {
    title: string;
  };
  refunds: Array<{
    amountCents: number;
    reason?: string;
    refundedAt: string;
    gatewayRefundId?: string | null;
  }>;
}

interface FinanceAnalytics {
  refundedCents: number;
  rejectedCancelledCents: number;
  totalCount: number;
  approvedCount: number;
  pendingCount: number;
  refundedCount: number;
  approvalRate: number;
  byMethod: PaymentMethodMetric[];
  byStatus?: PaymentStatusMetric[];
  series: {
    d30: RevenueSeriesPoint[];
    m6: RevenueSeriesPoint[];
  };
}

const filterSelectClassName = "mt-1 h-9 w-full min-w-0 rounded-xl border border-[#E5E5E5] bg-white px-3 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] dark:border-[#333333] dark:bg-[#202020] sm:mt-0 sm:w-auto";
const chartPaymentMethods = new Set(["IN_PERSON", "INFINITEPAY", "MERCADO_PAGO", "WHATSAPP_ARRANGED"]);

export default function AdminFinancePage() {
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [timezone, setTimezone] = useState<string>("America/Sao_Paulo");
  const [totals, setTotals] = useState({
    realApprovedCents: 0,
    simulatedApprovedCents: 0,
    pendingCents: 0,
  });
  const [analytics, setAnalytics] = useState<FinanceAnalytics>({
    refundedCents: 0,
    rejectedCancelledCents: 0,
    totalCount: 0,
    approvedCount: 0,
    pendingCount: 0,
    refundedCount: 0,
    approvalRate: 0,
    byMethod: [],
    byStatus: [],
    series: { d30: [], m6: [] },
  });
  const [period, setPeriod] = useState<OverviewPeriod>("30d");
  const [includeHistory, setIncludeHistory] = useState(false);
  const [refreshCount, setRefreshCount] = useState(0);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [methodFilter, setMethodFilter] = useState("ALL");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Modal Estorno
  const [refundPayment, setRefundPayment] = useState<PaymentItem | null>(null);
  const [refundStep, setRefundStep] = useState<1 | 2>(1);
  const [refundType, setRefundType] = useState<"FULL" | "PARTIAL">("FULL");
  const [refundAmountStr, setRefundAmountStr] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [confirmManualRefund, setConfirmManualRefund] = useState(false);
  const [requiresManualRefund, setRequiresManualRefund] = useState(false);
  const [isRefunding, setIsRefunding] = useState(false);
  const [refundError, setRefundError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const refreshPayments = () => setRefreshCount((count) => count + 1);

  useEffect(() => {
    const request = new AbortController();
    setIsLoading(true);
    setLoadError(null);
    const params = new URLSearchParams();
    if (!includeHistory) params.set("period", period);
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    if (methodFilter !== "ALL") params.set("method", methodFilter);

    fetch(`/api/payments?${params}`, { signal: request.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Não foi possível carregar os lançamentos.");
        return response.json();
      })
      .then((d) => {
        if (request.signal.aborted) return;
        if (d.timezone) setTimezone(d.timezone);
        setPayments(Array.isArray(d.payments) ? d.payments : []);
        if (d.totals) setTotals(d.totals);
        if (d.analytics) setAnalytics(d.analytics);
      })
      .catch(() => {
        if (request.signal.aborted) return;
        setLoadError("Não foi possível carregar os lançamentos.");
      })
      .finally(() => {
        if (!request.signal.aborted) setIsLoading(false);
      });
    return () => request.abort();
  }, [period, includeHistory, statusFilter, methodFilter, refreshCount]);

  // Confirmação manual de pagamento (Presencial ou WhatsApp)
  const handleConfirmManual = async (id: string) => {
    try {
      const res = await fetch(`/api/payments/${id}/confirm-manual`, {
        method: "POST",
      });
      if (res.ok) {
        setActionMessage("Pagamento confirmado manualmente com sucesso!");
        refreshPayments();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Abre o modal de estorno com valores calculados
  const handleOpenRefundModal = (p: PaymentItem) => {
    setRefundPayment(p);
    setRefundStep(1);
    setRefundType("FULL");
    setRefundReason("");
    setConfirmManualRefund(false);
    setRequiresManualRefund(
      (p.gatewayProvider || p.method) === "INFINITEPAY"
    );
    setRefundError(null);
    const totalRefunded = p.refunds.reduce((acc, r) => acc + r.amountCents, 0);
    const available = p.amountCents - totalRefunded;
    setRefundAmountStr((available / 100).toFixed(2).replace(".", ","));
  };

  // Processamento de Estorno
  const handleProcessRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundPayment) return;
    setIsRefunding(true);
    setRefundError(null);

    const totalRefunded = refundPayment.refunds.reduce((acc, r) => acc + r.amountCents, 0);
    const availableCents = refundPayment.amountCents - totalRefunded;

    let centsToRefund = availableCents;
    if (refundType === "PARTIAL") {
      const parsedCents = parseBrlToCents(refundAmountStr);
      if (parsedCents === null || parsedCents <= 0) {
        setRefundError("Informe um valor numérico válido para o estorno parcial.");
        setIsRefunding(false);
        return;
      }
      centsToRefund = parsedCents;
      if (centsToRefund > availableCents) {
        setRefundError(`O valor excede o saldo disponível para estorno (${formatBRL(availableCents)}).`);
        setIsRefunding(false);
        return;
      }
    }

    try {
      const res = await fetch(`/api/payments/${refundPayment.id}/refund`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountCents: centsToRefund,
          reason: refundReason,
          confirmManualRefund,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.requiresManualRefund) {
          setRequiresManualRefund(true);
        }
        setRefundError(data.error || "Não foi possível processar o estorno no provedor de pagamento.");
        setIsRefunding(false);
        return;
      }

      setRefundPayment(null);
      setRefundReason("");
      setConfirmManualRefund(false);
      setRequiresManualRefund(false);
      setIsRefunding(false);
      setActionMessage("Estorno processado com sucesso!");
      refreshPayments();
    } catch (e: unknown) {
      setRefundError("Erro de comunicação ao enviar solicitação de estorno.");
      setIsRefunding(false);
    }
  };

  const chartPeriod = includeHistory ? "6m" : period;
  const chartPoints = selectOverviewPoints(chartPeriod, analytics.series.d30, analytics.series.m6);
  const sparkReal = chartPoints.map((point) => point.realCents);
  const sparkSim = chartPoints.map((point) => point.simulatedCents);
  const sparkPend = chartPoints.map((point) => point.pendingCents);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 pb-4 border-b border-[#E5E5E5] dark:border-[#2C2C2C]">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
            Gestão Financeira
          </h1>
          <p className="text-xs sm:text-sm text-[#525252] dark:text-[#A6A6A6] mt-1">
            Controle de cobranças, evolução de recebimentos, estornos e separação clara de lançamentos simulados.
          </p>
        </div>

        <div className="w-full lg:w-auto">
          <OverviewPeriodFilter
            value={includeHistory ? null : period}
            periods={OVERVIEW_PERIOD_OPTIONS}
            onChange={(value) => {
              setPeriod(value);
              setIncludeHistory(false);
            }}
            appearance="buttons"
          />
        </div>
      </div>

      {actionMessage && <Alert variant="success">{actionMessage}</Alert>}
      {loadError && <Alert variant="destructive">{loadError}</Alert>}

      {/* Indicadores financeiros */}
      <div className="grid auto-rows-fr grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        {/* Receita real confirmada */}
        <div
          className="relative overflow-hidden rounded-2xl p-3.5 sm:p-5 bg-[var(--button-bg,var(--primary))] text-white shadow-md flex flex-col justify-between min-h-[120px] sm:min-h-[146px]"
          style={{
            background:
              "linear-gradient(135deg, var(--button-bg, var(--primary)) 0%, var(--primary) 100%)",
          }}
        >
          <div
            className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/15 blur-xl"
            aria-hidden="true"
          />
          <div className="relative z-10 flex items-center justify-between gap-1.5 sm:gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-white/95 leading-tight">
              Receita Real Confirmada
            </span>
            <div className="h-7 w-7 sm:h-8 sm:w-8 rounded-xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0">
              <DollarSign className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-white" />
            </div>
          </div>

          <div className="relative z-10 mt-2 flex items-end justify-between gap-2 sm:gap-3">
            <div className="min-w-0">
              <div className="font-heading text-lg sm:text-2xl font-bold tracking-tight tabular-nums text-white min-w-0 break-words">
                {formatBRL(totals.realApprovedCents)}
              </div>
              <p className="text-[10px] sm:text-[11px] text-white/90 mt-1 sm:mt-1.5 font-medium leading-snug">
                Recebimentos confirmados
              </p>
            </div>
            <MiniSparkline values={sparkReal} variant="on-accent" className="hidden max-w-16 shrink-0 lg:block" />
          </div>
        </div>

        {/* Recebimentos a Confirmar */}
        <Card className="bg-white dark:bg-[#1A1A1A] border-[#E5E5E5] dark:border-[#2C2C2C] flex flex-col justify-between min-h-[120px] sm:min-h-[146px] p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1.5 sm:gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-[#525252] dark:text-[#A6A6A6] leading-tight">
              Recebimentos a Confirmar
            </span>
            <div className="h-7 w-7 sm:h-8 sm:w-8 rounded-xl bg-amber-500/10 text-amber-600 dark:bg-[#242424] dark:text-amber-400 dark:border dark:border-[#333333] flex items-center justify-center shrink-0">
              <Clock className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
          </div>

          <div className="mt-2 flex items-end justify-between gap-2 sm:gap-3">
            <div className="font-heading text-lg sm:text-2xl font-bold tracking-tight tabular-nums text-[#171717] dark:text-[#F5F5F5] min-w-0 break-words">
              {formatBRL(totals.pendingCents)}
            </div>
            <MiniSparkline values={sparkPend} variant="amber" className="hidden max-w-20 shrink-0 lg:block" />
          </div>

          <p className="text-[10px] sm:text-xs text-[#737373] dark:text-[#8C8C8C] mt-1.5 sm:mt-2 leading-snug">
            {analytics.pendingCount} {analytics.pendingCount === 1 ? "lançamento aguardando confirmação" : "lançamentos aguardando confirmação"}
          </p>
        </Card>

        {/* Receita Simulada */}
        <Card className="bg-white dark:bg-[#1A1A1A] border-[#E5E5E5] dark:border-[#2C2C2C] flex flex-col justify-between min-h-[120px] sm:min-h-[146px] p-3.5 sm:p-5">
          <div className="flex items-start justify-between gap-1.5 sm:gap-2">
            <div className="flex flex-wrap items-center gap-1 min-w-0">
              <span className="text-[11px] sm:text-xs font-medium text-[#525252] dark:text-[#A6A6A6] leading-tight">
                Receita Simulada
              </span>
              <Badge variant="simulated" size="sm" className="text-[9px] px-1.5 py-0">
                SIMULADO
              </Badge>
            </div>
            <div className="h-7 w-7 sm:h-8 sm:w-8 rounded-xl bg-[var(--primary)]/10 text-[var(--button-outline-fg,var(--primary))] dark:bg-[#242424] dark:text-[#D0D0D0] dark:border dark:border-[#333333] flex items-center justify-center shrink-0">
              <Receipt className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
          </div>

          <div className="mt-2 flex items-end justify-between gap-2 sm:gap-3">
            <div className="font-heading text-lg sm:text-2xl font-bold tracking-tight tabular-nums text-[#171717] dark:text-[#F5F5F5] min-w-0 break-words">
              {formatBRL(totals.simulatedApprovedCents)}
            </div>
            <MiniSparkline values={sparkSim} variant="primary" className="hidden max-w-20 shrink-0 lg:block" />
          </div>

          <p className="text-[10px] sm:text-xs text-[#737373] dark:text-[#8C8C8C] mt-1.5 sm:mt-2 leading-snug">
            Ambiente de testes isolado
          </p>
        </Card>

        {/* Taxa de Aprovação & Estornos */}
        <Card className="bg-white dark:bg-[#1A1A1A] border-[#E5E5E5] dark:border-[#2C2C2C] flex flex-col justify-between min-h-[120px] sm:min-h-[146px] p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1.5 sm:gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-[#525252] dark:text-[#A6A6A6] leading-tight">
              Efetivação &amp; Estornos
            </span>
            <div className="h-7 w-7 sm:h-8 sm:w-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:bg-[#242424] dark:text-emerald-400 dark:border dark:border-[#333333] flex items-center justify-center shrink-0">
              <TrendingUp className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-heading text-xl sm:text-3xl font-bold tracking-tight tabular-nums text-[#171717] dark:text-[#F5F5F5]">
              {analytics.approvalRate}%
            </span>
            <span className="text-[11px] sm:text-xs text-emerald-600 dark:text-emerald-400 font-medium">
              {analytics.approvedCount} aprov.
            </span>
          </div>

          <p className="text-[10px] sm:text-xs text-[#737373] dark:text-[#8C8C8C] mt-1.5 sm:mt-2 tabular-nums leading-snug">
            {analytics.refundedCount} {analytics.refundedCount === 1 ? "estorno" : "estornos"} · {formatBRL(analytics.refundedCents)}
          </p>
        </Card>
      </div>

      {/* Gráficos Financeiros (Evolução Temporal + Distribuição por Meio/Status) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        <div className="min-w-0 lg:col-span-8">
          <StemPerformanceChart
            title="Evolução Financeira"
            subtitle={includeHistory ? "Receitas confirmadas e valores pendentes nos últimos 6 meses" : "Receitas confirmadas e valores pendentes no período selecionado"}
            points={chartPoints}
            groupByMonth={chartPeriod === "6m"}
            showAppointmentsCount={false}
            className="lg:h-full"
          />
        </div>

        <div className="min-w-0 lg:col-span-4">
          <PaymentMethodsDonutChart
            byMethod={analytics.byMethod.filter(({ method }) => chartPaymentMethods.has(method))}
            byStatus={analytics.byStatus}
            approvalRate={analytics.approvalRate}
            totalCount={analytics.totalCount}
            className="h-full"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 items-end gap-2.5 rounded-xl border border-[#E5E5E5] bg-white p-3.5 dark:border-[#2C2C2C] dark:bg-[#141414] sm:flex sm:flex-wrap sm:items-center sm:gap-3">
        <label className="min-w-0 text-xs text-[#666666] dark:text-[#A6A6A6] sm:flex sm:items-center sm:gap-2">
          Status
          <select className={filterSelectClassName} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">Todos os status</option>
            <option value="APPROVED">Aprovados</option>
            <option value="PENDING">Pendentes</option>
            <option value="REFUNDED">Estornados</option>
            <option value="CANCELLED">Cancelados</option>
            <option value="REJECTED">Rejeitados</option>
          </select>
        </label>
        <label className="min-w-0 text-xs text-[#666666] dark:text-[#A6A6A6] sm:flex sm:items-center sm:gap-2">
          Meio de pagamento
          <select className={filterSelectClassName} value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)}>
            <option value="ALL">Todos os meios</option>
            <option value="ASAAS">Asaas</option>
            <option value="CREDIT_CARD">Cartão de crédito</option>
            <option value="INFINITEPAY">InfinitePay</option>
            <option value="MERCADO_PAGO">Mercado Pago</option>
            <option value="PAGBANK">PagBank / PagSeguro</option>
            <option value="PIX">Pix</option>
            <option value="PIX_DIRECT">Pix Direto</option>
            <option value="IN_PERSON">Presencial</option>
            <option value="WHATSAPP_ARRANGED">Combinado WhatsApp</option>
            <option value="ONLINE_SIMULATED">Online Simulado</option>
          </select>
        </label>
        <Button
          type="button"
          variant={includeHistory ? "primary" : "outline"}
          size="sm"
          aria-pressed={includeHistory}
          onClick={() => setIncludeHistory((value) => !value)}
          className="col-span-2 justify-self-start min-h-9"
        >
          Todo o histórico
        </Button>
      </div>

      <Card className="bg-white dark:bg-[#1A1A1A] border-[#E5E5E5] dark:border-[#2C2C2C]">
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 border-b border-[#E5E5E5] px-4 py-3 dark:border-[#2C2C2C] sm:px-5 sm:py-3">
          <CardTitle className="text-base">Lançamentos</CardTitle>
          {!isLoading && <span className="text-xs tabular-nums text-[#666666] dark:text-[#A6A6A6]">{payments.length} {payments.length === 1 ? "registro" : "registros"}</span>}
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-xs text-[#737373] animate-pulse">
              Carregando lançamentos financeiros...
            </div>
          ) : payments.length > 0 ? (
            <>
              {/* Visualização Mobile em Cards */}
              <div className="md:hidden divide-y divide-[#E5E5E5] dark:divide-[#2C2C2C]">
                {payments.map((p) => (
                  <div key={p.id} className="p-4 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-semibold text-sm block text-[#171717] dark:text-[#F5F5F5] truncate">
                          {p.patient.fullName}
                        </span>
                        <span className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">
                          {p.patient.phone}
                        </span>
                      </div>
                      <span className="font-bold font-mono tabular-nums text-sm text-[#171717] dark:text-[#F5F5F5] shrink-0">
                        {formatBRL(p.amountCents)}
                      </span>
                    </div>

                    <div className="text-[#404040] dark:text-[#D0D0D0]">
                      {p.appointment ? (
                        <span>Consulta: {p.appointment.service.name}</span>
                      ) : p.package ? (
                        <span>Pacote: {p.package.title}</span>
                      ) : (
                        <span>Lançamento Geral</span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={
                            p.status === "APPROVED"
                              ? "success"
                              : p.status === "PENDING"
                              ? "warning"
                              : p.status === "REFUNDED"
                              ? "outline"
                              : "destructive"
                          }
                        >
                          {formatPaymentStatus(p.status)}
                        </Badge>
                        <span className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">
                          {formatPaymentMethod(p.method)}
                        </span>
                        {p.isSimulated && (
                          <Badge variant="simulated" size="sm">
                            Simulado
                          </Badge>
                        )}
                      </div>
                      <span className="text-[11px] text-[#737373] dark:text-[#A6A6A6] tabular-nums">
                        {formatDate(p.createdAt, timezone)}
                      </span>
                    </div>

                    {(p.status === "PENDING" || p.status === "APPROVED") && (
                      <div className="pt-1.5">
                        {p.status === "PENDING" && (
                          <Button
                            variant="primary"
                            size="sm"
                            className="w-full h-9 text-xs gap-1.5"
                            onClick={() => handleConfirmManual(p.id)}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-current" />
                            <span>Confirmar Pagamento</span>
                          </Button>
                        )}

                        {p.status === "APPROVED" && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="w-full h-9 text-xs gap-1.5 text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:border-red-900/50 dark:hover:bg-red-950/40"
                            onClick={() => handleOpenRefundModal(p)}
                          >
                            <RotateCcw className="h-3.5 w-3.5 text-current" />
                            <span>Estornar</span>
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Visualização Desktop em Tabela */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8F8F8] dark:bg-[#141414] border-b border-[#E5E5E5] dark:border-[#2C2C2C] text-[#737373] dark:text-[#A6A6A6]">
                    <tr>
                      <th className="py-3.5 px-4 sm:px-6 font-semibold">Paciente</th>
                      <th className="py-3.5 px-4 sm:px-6 font-semibold">Referência</th>
                      <th className="py-3.5 px-4 sm:px-6 font-semibold">Valor</th>
                      <th className="py-3.5 px-4 sm:px-6 font-semibold">Método</th>
                      <th className="py-3.5 px-4 sm:px-6 font-semibold">Status</th>
                      <th className="py-3.5 px-4 sm:px-6 font-semibold">Data</th>
                      <th className="py-3.5 px-4 sm:px-6 font-semibold text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E5E5] dark:divide-[#2C2C2C]">
                    {payments.map((p) => (
                      <tr key={p.id} className="hover:bg-[#F8F8F8] dark:hover:bg-[#242424]/50 transition-colors">
                        <td className="py-3.5 px-4 sm:px-6">
                          <span className="font-semibold block text-[#171717] dark:text-[#F5F5F5]">{p.patient.fullName}</span>
                          <span className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">{p.patient.phone}</span>
                        </td>

                        <td className="py-3.5 px-4 sm:px-6 text-[#171717] dark:text-[#F5F5F5]">
                          {p.appointment ? (
                            <span>Consulta: {p.appointment.service.name}</span>
                          ) : p.package ? (
                            <span>Pacote: {p.package.title}</span>
                          ) : (
                            <span>Lançamento Geral</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 sm:px-6 font-bold font-mono tabular-nums text-sm text-[#171717] dark:text-[#F5F5F5]">
                          {formatBRL(p.amountCents)}
                        </td>

                        <td className="py-3.5 px-4 sm:px-6">
                          <span>{formatPaymentMethod(p.method)}</span>
                          {p.isSimulated && (
                            <Badge variant="simulated" size="sm" className="ml-1.5">
                              Simulado
                            </Badge>
                          )}
                        </td>

                        <td className="py-3.5 px-4 sm:px-6">
                          <Badge
                            variant={
                              p.status === "APPROVED"
                                ? "success"
                                : p.status === "PENDING"
                                ? "warning"
                                : p.status === "REFUNDED"
                                ? "outline"
                                : "destructive"
                            }
                          >
                            {formatPaymentStatus(p.status)}
                          </Badge>
                        </td>

                        <td className="py-3.5 px-4 sm:px-6 text-[#737373] dark:text-[#A6A6A6] tabular-nums">
                          {formatDate(p.createdAt, timezone)}
                        </td>

                        <td className="py-3.5 px-4 sm:px-6 text-right space-x-2">
                          {p.status === "PENDING" && (
                            <Button
                              variant="primary"
                              size="sm"
                              className="h-8 text-xs gap-1"
                              onClick={() => handleConfirmManual(p.id)}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-current" />
                              <span>Confirmar Pagamento</span>
                            </Button>
                          )}

                          {p.status === "APPROVED" && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 text-xs text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:border-red-900/50 dark:hover:bg-red-950/40"
                              onClick={() => handleOpenRefundModal(p)}
                            >
                              <RotateCcw className="h-3.5 w-3.5 text-current" />
                              <span>Estornar</span>
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="p-12 text-center text-xs text-[#737373] dark:text-[#A6A6A6]">
              Nenhum registro financeiro encontrado com os filtros selecionados.
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal de Estorno Autorizado (2 Etapas — Progressive Disclosure) */}
      {refundPayment && (() => {
        const totalRefunded = refundPayment.refunds.reduce((acc, r) => acc + r.amountCents, 0);
        const availableCents = refundPayment.amountCents - totalRefunded;
        const providerName = formatPaymentMethod(refundPayment.gatewayProvider || refundPayment.method);
        const rawProv = refundPayment.gatewayProvider || refundPayment.method;
        const isAutomaticApi = rawProv === "MERCADO_PAGO" || rawProv === "PAGBANK";
        const isManualApp = rawProv === "INFINITEPAY" || requiresManualRefund;

        const parsedPartialCents = parseBrlToCents(refundAmountStr) ?? 0;
        const refundSummaryCents = refundType === "FULL" ? availableCents : parsedPartialCents;

        return (
          <Modal
            isOpen={!!refundPayment}
            onClose={() => setRefundPayment(null)}
            title="Autorizar Estorno de Pagamento"
            description={`Paciente: ${refundPayment.patient.fullName}`}
          >
            <form onSubmit={handleProcessRefund} className="space-y-4 text-xs">
              <StepProgress
                variant="compact"
                steps={[
                  { id: 1, label: "Tipo e Valor", shortLabel: "Valor" },
                  { id: 2, label: "Motivo e Confirmação", shortLabel: "Confirmar" },
                ]}
                currentStep={refundStep}
                onStepClick={(stepId) => {
                  if (stepId < refundStep) {
                    setRefundError(null);
                    setRefundStep(1);
                  }
                }}
              />

              {refundError && (
                <Alert variant="destructive" className="py-2.5">
                  {refundError}
                </Alert>
              )}

              {refundStep === 1 && (
                <div className="space-y-4">
                  {/* Detalhes do Pagamento Original */}
                  <div className="rounded-xl border border-slate-200 dark:border-[#2C2C2C] bg-slate-50/70 dark:bg-[#1E1E1E] p-3.5 space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500 dark:text-slate-400">Provedor Original:</span>
                      <Badge variant="outline" className="font-semibold text-slate-800 dark:text-slate-200">
                        {providerName}
                      </Badge>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500 dark:text-slate-400">Valor Original da Cobrança:</span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {formatBRL(refundPayment.amountCents)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center pt-1 border-t border-slate-200/60 dark:border-[#2C2C2C]">
                      <span className="text-slate-700 dark:text-slate-300 font-semibold">Saldo Disponível para Estorno:</span>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                        {formatBRL(availableCents)}
                      </span>
                    </div>
                  </div>

                  {/* Opção de Estorno Integral ou Parcial */}
                  <div className="space-y-2">
                    <label className="font-semibold text-slate-800 dark:text-slate-200 block">
                      Modalidade do Estorno
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className={`flex items-center gap-2 p-2.5 border rounded-xl cursor-pointer transition-colors ${refundType === "FULL" ? "border-[var(--primary)] bg-[var(--primary)]/10" : "bg-white dark:bg-[#242424] border-slate-200 dark:border-[#333]"}`}>
                        <input
                          type="radio"
                          name="refundType"
                          value="FULL"
                          checked={refundType === "FULL"}
                          onChange={() => {
                            setRefundType("FULL");
                            setRefundError(null);
                          }}
                          className="accent-[var(--primary)]"
                        />
                        <span className="font-medium">Estorno Total</span>
                      </label>
                      <label className={`flex items-center gap-2 p-2.5 border rounded-xl cursor-pointer transition-colors ${refundType === "PARTIAL" ? "border-[var(--primary)] bg-[var(--primary)]/10" : "bg-white dark:bg-[#242424] border-slate-200 dark:border-[#333]"}`}>
                        <input
                          type="radio"
                          name="refundType"
                          value="PARTIAL"
                          checked={refundType === "PARTIAL"}
                          onChange={() => {
                            setRefundType("PARTIAL");
                            setRefundError(null);
                          }}
                          className="accent-[var(--primary)]"
                        />
                        <span className="font-medium">Estorno Parcial</span>
                      </label>
                    </div>
                  </div>

                  {refundType === "PARTIAL" && (
                    <div className="space-y-1">
                      <label className="font-semibold text-slate-800 dark:text-slate-200">
                        Valor a Estornar (R$)
                      </label>
                      <Input
                        placeholder="0,00"
                        value={refundAmountStr}
                        onChange={(e) => {
                          setRefundAmountStr(e.target.value);
                          setRefundError(null);
                        }}
                        required
                      />
                      <span className="text-[11px] text-slate-500">
                        Máximo permitido: {formatBRL(availableCents)}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#2C2C2C]">
                    <Button type="button" variant="ghost" onClick={() => setRefundPayment(null)} className="w-full sm:w-auto">
                      Cancelar
                    </Button>
                    <Button
                      type="button"
                      onClick={() => {
                        if (refundType === "PARTIAL") {
                          if (parsedPartialCents <= 0) {
                            setRefundError("Informe um valor válido maior que zero para o estorno parcial.");
                            return;
                          }
                          if (parsedPartialCents > availableCents) {
                            setRefundError(`O valor informado excede o saldo disponível (${formatBRL(availableCents)}).`);
                            return;
                          }
                        }
                        setRefundError(null);
                        setRefundStep(2);
                      }}
                      className="w-full sm:w-auto gap-1.5"
                    >
                      <span>Continuar</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )}

              {refundStep === 2 && (
                <div className="space-y-4">
                  <div className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#2C2C2C] bg-slate-50/70 dark:bg-[#1E1E1E] flex items-center justify-between gap-2">
                    <span className="text-slate-600 dark:text-slate-300 font-medium">
                      {refundType === "FULL" ? "Estorno Total" : "Estorno Parcial"} ({providerName})
                    </span>
                    <span className="font-mono font-bold text-sm text-rose-600 dark:text-rose-400">
                      {formatBRL(refundSummaryCents)}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-slate-800 dark:text-slate-200">
                      Motivo do Estorno (Obrigatório)
                    </label>
                    <Input
                      placeholder="Ex: Cancelamento solicitado pelo paciente com antecedência"
                      value={refundReason}
                      onChange={(e) => setRefundReason(e.target.value)}
                      required
                    />
                  </div>

                  <div className="space-y-2.5">
                    <Alert variant="warning" className="py-2.5 text-[11px]">
                      {isManualApp ? (
                        <>
                          <strong>Estorno pelo aplicativo {providerName} (Manual):</strong> o <strong>{providerName}</strong> <strong>não estorna pelo Chamada PSI</strong>. O estorno precisa ser solicitado manualmente no aplicativo ou painel do <strong>{providerName}</strong> — esta tela serve apenas para confirmar e registrar o estorno no histórico financeiro.
                        </>
                      ) : isAutomaticApi ? (
                        <>
                          <strong>Estorno automático via API ({providerName}):</strong> ao confirmar, o Chamada PSI envia a ordem de devolução diretamente ao <strong>{providerName}</strong> e atualiza o status financeiro. Esta ação não pode ser desfeita.
                        </>
                      ) : (
                        <>
                          <strong>Estorno manual ({providerName}):</strong> este botão não devolve o dinheiro automaticamente — realize a devolução diretamente ao paciente (Pix, dinheiro ou maquininha) e confirme abaixo apenas para registrar no histórico do Chamada PSI.
                        </>
                      )}
                    </Alert>

                    {isManualApp && (
                      <label className="flex items-start gap-2 p-2.5 rounded-xl border border-amber-500/30 bg-amber-50/50 dark:bg-amber-950/20 cursor-pointer text-[11px] text-slate-700 dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={confirmManualRefund}
                          onChange={(e) => setConfirmManualRefund(e.target.checked)}
                          className="mt-0.5 accent-[var(--primary)]"
                          required
                        />
                        <span>
                          Estou ciente de que o <strong>{providerName}</strong> não estorna pelo Chamada PSI e confirmo que já solicitei (ou vou solicitar agora) o estorno manualmente no aplicativo/painel do <strong>{providerName}</strong>.
                        </span>
                      </label>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:flex sm:justify-between gap-2 pt-3 border-t border-slate-200 dark:border-[#2C2C2C]">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setRefundError(null);
                        setRefundStep(1);
                      }}
                      className="w-full sm:w-auto gap-1.5"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>Voltar</span>
                    </Button>
                    <Button type="submit" variant="destructive" isLoading={isRefunding} className="w-full sm:w-auto">
                      {isAutomaticApi ? "Confirmar e Processar Estorno" : "Confirmar e Registrar Estorno"}
                    </Button>
                  </div>
                </div>
              )}
            </form>
          </Modal>
        );
      })()}
    </div>
  );
}
