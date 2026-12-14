"use client";

import React, { useEffect, useState } from "react";
import {
  formatBRL,
  formatDate,
  formatTime,
  formatPaymentMethod,
} from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { useConfirm, useToast } from "@/components/ui/feedback-provider";
import { PaymentProviderLogo } from "@/components/payments/payment-provider-logo";
import {
  Boxes,
  CheckCircle,
  XCircle,
  CreditCard,
  ExternalLink,
  Loader2,
  Clock,
} from "pulsoicon-react";

interface PackageProposal {
  id: string;
  title: string;
  description?: string;
  totalPriceCents: number;
  status: "PROPOSED" | "ACCEPTED" | "REJECTED" | "EXPIRED";
  expiresAt?: string;
  holds: Array<{
    id: string;
    startAt: string;
  }>;
  appointments: Array<{
    id: string;
    startAt: string;
  }>;
}

interface OnlineGatewayOption {
  provider: "MERCADO_PAGO" | "PAGBANK" | "INFINITEPAY";
  name: string;
  isDefault: boolean;
  instructions?: string | null;
  isSandbox?: boolean;
}

interface PaymentRecord {
  id: string;
  amountCents: number;
  status: string;
  method: string;
  gatewayProvider?: string | null;
  checkoutUrl?: string | null;
  isSimulated?: boolean;
  createdAt: string;
  paymentExpiresAt?: string | null;
  appointmentId?: string | null;
  appointment?: {
    id?: string;
    startAt?: string;
    status?: string;
    service: { name: string };
  } | null;
  package?: {
    title: string;
  } | null;
}

interface PayCheckoutState {
  paymentId: string;
  amountCents: number;
  gatewayProvider: string;
  checkoutUrl?: string | null;
}

export default function PatientFinancePage() {
  const confirm = useConfirm();
  const { toast } = useToast();
  const [packages, setPackages] = useState<PackageProposal[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [onlineGateways, setOnlineGateways] = useState<OnlineGatewayOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const expiredRefreshRef = React.useRef<string>("");

  // Modal de pagamento da fatura
  const [payModalInvoice, setPayModalInvoice] = useState<PaymentRecord | null>(null);
  const [selectedGateway, setSelectedGateway] = useState<string>("");
  const [isGeneratingPay, setIsGeneratingPay] = useState(false);
  const [payCheckout, setPayCheckout] = useState<PayCheckoutState | null>(null);
  const [payModalError, setPayModalError] = useState<string | null>(null);

  // Modal de cancelamento da fatura
  const [cancelModalInvoice, setCancelModalInvoice] = useState<PaymentRecord | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelModalError, setCancelModalError] = useState<string | null>(null);

  const fetchData = () => {
    setIsLoading(true);
    Promise.all([
      fetch("/api/packages").then((r) => r.json()),
      fetch("/api/payments").then((r) => r.json()),
    ])
      .then(([pkgs, payData]) => {
        setPackages(Array.isArray(pkgs) ? pkgs : []);
        setPayments(Array.isArray(payData.payments) ? payData.payments : []);
        setOnlineGateways(
          Array.isArray(payData.onlineGateways) ? payData.onlineGateways : []
        );
        setIsLoading(false);
      })
      .catch((e) => {
        console.error(e);
        setIsLoading(false);
      });
  };

  useEffect(() => {
    fetchData();

    // Se o paciente retornou do Checkout Integrado InfinitePay, confirma o status via /payment_check
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const orderNsu = params.get("order_nsu");
      const transactionNsu = params.get("transaction_nsu") || undefined;
      const slug = params.get("slug") || undefined;
      const receiptUrl = params.get("receipt_url") || undefined;
      const captureMethod = params.get("capture_method") || undefined;

      if (orderNsu && (transactionNsu || slug)) {
        fetch("/api/payments/infinitepay/confirm-return", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            order_nsu: orderNsu,
            transaction_nsu: transactionNsu,
            slug,
            receipt_url: receiptUrl,
            capture_method: captureMethod,
          }),
        })
          .then((r) => r.json())
          .then((res) => {
            if (res?.paid) {
              setActionMessage(res.message || "Pagamento confirmado com sucesso!");
              fetchData();
            }
          })
          .catch(() => {});
      }

      // Se o paciente retornou do Checkout Pro do Mercado Pago, confirma imediatamente via API oficial
      const mpPaymentId = params.get("payment_id") || params.get("collection_id");
      const mpExternalRef = params.get("external_reference") || undefined;
      if (mpPaymentId && mpPaymentId !== "null") {
        fetch("/api/payments/mercadopago/confirm-return", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            payment_id: mpPaymentId,
            external_reference: mpExternalRef,
          }),
        })
          .then((r) => r.json())
          .then((res) => {
            if (res?.paid) {
              setActionMessage(res.message || "Pagamento confirmado com sucesso!");
              fetchData();
            }
          })
          .catch(() => {});
      }
    }
  }, []);

  const handleAcceptPackage = async (id: string) => {
    try {
      setActionError(null);
      const res = await fetch(`/api/packages/${id}/accept`, { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        const msg = data.message || "Proposta aceita com sucesso!";
        setActionMessage(msg);
        toast.success(msg);
        fetchData();
      } else {
        const msg = data.error || "Não foi possível aceitar a proposta.";
        setActionError(msg);
        toast.error(msg);
      }
    } catch (e) {
      console.error(e);
      const msg = "Erro ao aceitar proposta.";
      setActionError(msg);
      toast.error(msg);
    }
  };

  const handleRejectPackage = async (id: string) => {
    const ok = await confirm({
      title: "Recusar proposta de pacote?",
      description:
        "Ao recusar esta proposta, todos os horários reservados para este pacote serão liberados imediatamente.",
      confirmLabel: "Recusar proposta",
      variant: "danger",
    });
    if (!ok) return;

    try {
      setActionError(null);
      const res = await fetch(`/api/packages/${id}/reject`, { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        const msg = data.message || "Proposta recusada.";
        setActionMessage(msg);
        toast.success(msg);
        fetchData();
      } else {
        const msg = data.error || "Não foi possível recusar a proposta.";
        setActionError(msg);
        toast.error(msg);
      }
    } catch (e) {
      console.error(e);
      const msg = "Erro ao recusar proposta.";
      setActionError(msg);
      toast.error(msg);
    }
  };

  const triggerInvoiceCheckout = async (
    invoice: PaymentRecord,
    provider?: string
  ) => {
    setIsGeneratingPay(true);
    setPayModalError(null);
    setPayCheckout(null);
    try {
      const res = await fetch(`/api/payments/${invoice.id}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(provider ? { gatewayProvider: provider } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.payment?.checkoutUrl) {
        setPayModalError(
          data.error || "Não foi possível preparar o checkout deste meio de pagamento."
        );
        return;
      }

      setPayCheckout({
        paymentId: data.payment.id,
        amountCents: data.payment.amountCents,
        gatewayProvider: data.payment.gatewayProvider,
        checkoutUrl: data.payment.checkoutUrl,
      });
      setSelectedGateway(data.payment.gatewayProvider || "");
      fetchData();
    } catch {
      setPayModalError("Erro de comunicação ao preparar o pagamento.");
    } finally {
      setIsGeneratingPay(false);
    }
  };

  const openPayModal = (invoice: PaymentRecord) => {
    setPayModalInvoice(invoice);
    setPayCheckout(null);
    setPayModalError(null);

    const preferredGateway =
      onlineGateways.find(
        (g) => g.provider === invoice.gatewayProvider || g.provider === invoice.method
      )?.provider ||
      onlineGateways.find((g) => g.isDefault)?.provider ||
      onlineGateways[0]?.provider ||
      "";

    setSelectedGateway(preferredGateway);
    if (preferredGateway) {
      triggerInvoiceCheckout(invoice, preferredGateway);
    }
  };

  const closePayModal = () => {
    setPayModalInvoice(null);
    setPayCheckout(null);
    setPayModalError(null);
  };

  const openCancelModal = (invoice: PaymentRecord) => {
    setCancelModalInvoice(invoice);
    setCancelReason("");
    setCancelModalError(null);
  };

  const handleConfirmCancelInvoice = async () => {
    if (!cancelModalInvoice) return;
    setIsCancelling(true);
    setCancelModalError(null);
    try {
      const res = await fetch(`/api/payments/${cancelModalInvoice.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: cancelReason.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setCancelModalError(data.error || "Não foi possível cancelar a fatura.");
        return;
      }
      setActionMessage(data.message || "Fatura cancelada com sucesso.");
      setCancelModalInvoice(null);
      setCancelReason("");
      fetchData();
    } catch {
      setCancelModalError("Erro de comunicação ao cancelar a fatura.");
    } finally {
      setIsCancelling(false);
    }
  };

  const getInvoiceTitle = (p: PaymentRecord) =>
    p.appointment
      ? p.appointment.service.name
      : p.package
      ? p.package.title
      : "Consulta";

  const getPendingSubtitle = (p: PaymentRecord) => {
    if (p.status === "REJECTED") {
      return "Pagamento anterior recusado. Clique em Pagar agora para tentar novamente.";
    }
    if (p.method === "WHATSAPP_ARRANGED") {
      return "Condição a combinar diretamente com o profissional.";
    }
    if (p.method === "IN_PERSON") {
      return onlineGateways.length > 0
        ? "Acerto previsto no consultório, ou clique em Pagar agora para quitar online."
        : "O acerto pode ser realizado diretamente no consultório (dinheiro/cartão) ou via Pix com o profissional.";
    }
    return `Fatura online via ${formatPaymentMethod(
      p.method
    )}. Clique em Pagar agora para concluir no checkout oficial.`;
  };

  const getHistoryStatusBadge = (p: PaymentRecord) => {
    if (p.status === "APPROVED") {
      return (
        <Badge variant="success">
          {p.amountCents === 0 ? "Cortesia" : "Pago"}
        </Badge>
      );
    }
    if (p.status === "CANCELLED") {
      return (
        <Badge
          variant="outline"
          className="text-slate-500 border-slate-300 dark:border-slate-700"
        >
          Cancelado
        </Badge>
      );
    }
    if (p.status === "REFUNDED") {
      return (
        <Badge
          variant="outline"
          className="text-sky-600 border-sky-300 dark:border-sky-700"
        >
          Estornado
        </Badge>
      );
    }
    if (p.status === "REJECTED") {
      return <Badge variant="destructive">Recusado</Badge>;
    }
    return (
      <Badge variant="warning">
        {p.method === "WHATSAPP_ARRANGED" ? "Em espera" : "A pagar"}
      </Badge>
    );
  };

  const pendingProposals = packages.filter((p) => p.status === "PROPOSED");
  const pendingPayments = payments.filter(
    (p) => p.status === "PENDING" || p.status === "REJECTED"
  );

  // Relógio em tempo real (1s) para contagem regressiva de 30 minutos nas faturas online
  const hasCountdownInvoices = pendingPayments.some((p) => Boolean(p.paymentExpiresAt));
  useEffect(() => {
    if (!hasCountdownInvoices) return;
    setNowMs(Date.now());
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [hasCountdownInvoices]);

  // Quando alguma fatura atingir 00:00, recarrega para aplicar o cancelamento automático
  useEffect(() => {
    const expiredIds = pendingPayments
      .filter((p) => p.paymentExpiresAt && new Date(p.paymentExpiresAt).getTime() <= nowMs)
      .map((p) => p.id)
      .sort()
      .join(",");

    if (expiredIds && expiredRefreshRef.current !== expiredIds) {
      expiredRefreshRef.current = expiredIds;
      fetchData();
    }
  }, [pendingPayments, nowMs]);

  const formatPaymentCountdown = (expiresAtIso?: string | null): { text: string; remainingMs: number } | null => {
    if (!expiresAtIso) return null;
    const remainingMs = Math.max(0, new Date(expiresAtIso).getTime() - nowMs);
    const totalSeconds = Math.floor(remainingMs / 1000);
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return {
      remainingMs,
      text: `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`,
    };
  };

  return (
    <div className="space-y-6 w-full">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
          Pagamentos & Pacotes
        </h1>
        <p className="text-xs sm:text-sm text-[#737373] dark:text-[#A6A6A6]">
          Consulte suas faturas em aberto, realize pagamentos online e avalie
          propostas de pacotes de sessões.
        </p>
      </div>

      {actionMessage && <Alert variant="success">{actionMessage}</Alert>}
      {actionError && <Alert variant="destructive">{actionError}</Alert>}

      {/* Propostas de Pacotes Pendentes */}
      {pendingProposals.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-lg font-bold flex items-center gap-2 text-[#171717] dark:text-[#F5F5F5]">
            <Boxes className="h-5 w-5 text-[var(--primary)] dark:text-[#C0C0C0]" />
            <span>Propostas de Pacotes Aguardando sua Aprovação</span>
          </h2>

          <div className="grid grid-cols-1 gap-4">
            {pendingProposals.map((pkg) => (
              <Card
                key={pkg.id}
                className="border-[var(--primary)]/60 dark:border-[#393939] shadow-md"
              >
                <CardHeader className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-2">
                  <div className="min-w-0">
                    <CardTitle className="text-base sm:text-lg font-bold break-words">
                      {pkg.title}
                    </CardTitle>
                    <CardDescription className="text-xs mt-1">
                      {pkg.description ||
                        "Pacote de sessões terapêuticas personalizadas"}
                    </CardDescription>
                  </div>
                  <span className="text-lg sm:text-xl font-extrabold text-[var(--primary)] dark:text-[#F5F5F5] shrink-0">
                    {formatBRL(pkg.totalPriceCents)}
                  </span>
                </CardHeader>

                <CardContent className="space-y-4 text-xs">
                  <div className="p-3 bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#393939] rounded-xl space-y-1">
                    <span className="font-semibold block text-[#171717] dark:text-[#F5F5F5]">
                      Sessões e Horários Propostos:
                    </span>
                    {pkg.holds.map((h, i) => (
                      <div
                        key={i}
                        className="text-[#525252] dark:text-[#D0D0D0]"
                      >
                        • Sessão {i + 1}:{" "}
                        <strong>{formatDate(h.startAt)}</strong> às{" "}
                        <strong>{formatTime(h.startAt)}</strong>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-[#E5E5E5] dark:border-[#393939]">
                    <span className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">
                      Ao aceitar, todas as consultas acima serão confirmadas
                      simultaneamente na agenda.
                    </span>

                    <div className="flex gap-2 w-full sm:w-auto">
                      <Button
                        size="sm"
                        variant="destructive"
                        className="flex-1 sm:flex-none text-xs"
                        onClick={() => handleRejectPackage(pkg.id)}
                      >
                        <XCircle className="h-3.5 w-3.5 mr-1" />
                        Recusar
                      </Button>
                      <Button
                        size="sm"
                        className="flex-1 sm:flex-none text-xs"
                        onClick={() => handleAcceptPackage(pkg.id)}
                      >
                        <CheckCircle className="h-3.5 w-3.5 mr-1" />
                        Aceitar Proposta
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Faturas e Cobranças em Aberto (A Pagar) */}
      {pendingPayments.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-bold flex items-center gap-2 text-[#171717] dark:text-[#F5F5F5]">
              <CreditCard className="h-5 w-5 text-amber-500 shrink-0" />
              <span>Faturas em Aberto (A Pagar)</span>
            </h2>
            <Badge variant="warning" className="font-semibold text-xs">
              {pendingPayments.length} fatura(s) a pagar
            </Badge>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {pendingPayments.map((p) => {
              const isWaiting = p.method === "WHATSAPP_ARRANGED";
              const isRejected = p.status === "REJECTED";
              const title = getInvoiceTitle(p);
              const dateInfo = p.appointment?.startAt
                ? formatDate(p.appointment.startAt)
                : formatDate(p.createdAt);
              const canPayOnline =
                onlineGateways.length > 0 || Boolean(p.checkoutUrl);
              const countdown = formatPaymentCountdown(p.paymentExpiresAt);
              const isUrgentCountdown = Boolean(
                countdown && countdown.remainingMs <= 5 * 60 * 1000
              );

              return (
                <Card
                  key={p.id}
                  className="border-amber-300 dark:border-amber-500/40 bg-amber-50/40 dark:bg-amber-950/20 shadow-xs"
                >
                  <div className="p-4 flex flex-col gap-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-[#171717] dark:text-[#F5F5F5] truncate">
                            {title}
                          </span>
                          <Badge
                            variant={isRejected ? "destructive" : "warning"}
                            className="text-[10px] shrink-0 font-medium"
                          >
                            {isRejected
                              ? "Recusado"
                              : isWaiting
                              ? "Em espera"
                              : "A pagar"}
                          </Badge>
                          {countdown && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold font-mono tabular-nums ${
                                isUrgentCountdown
                                  ? "bg-rose-100 text-rose-700 border border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-700"
                                  : "bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-900/40 dark:text-amber-200 dark:border-amber-700/60"
                              }`}
                            >
                              <Clock className="h-3 w-3 shrink-0" />
                              <span>
                                {countdown.remainingMs > 0
                                  ? `Pagar em ${countdown.text}`
                                  : "Expirando..."}
                              </span>
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#737373] dark:text-[#A6A6A6]">
                          {p.appointment
                            ? `Data da consulta: ${dateInfo}`
                            : `Emitida em: ${dateInfo}`}{" "}
                          • {formatPaymentMethod(p.method)}
                        </p>
                        <p className="text-[11px] text-[#737373] dark:text-[#8C8C8C]">
                          {countdown
                            ? "Conclua o pagamento antes do tempo acabar ou o horário voltará a ficar disponível na agenda."
                            : getPendingSubtitle(p)}
                        </p>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-1 shrink-0">
                        <span className="text-xs text-[#737373] dark:text-[#A6A6A6] sm:block hidden">
                          Valor:
                        </span>
                        <span className="text-base sm:text-lg font-bold font-mono text-[#171717] dark:text-[#F5F5F5]">
                          {formatBRL(p.amountCents)}
                        </span>
                      </div>
                    </div>

                    {/* Ações da fatura em aberto: Pagar agora e Cancelar fatura */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-3 border-t border-amber-200/70 dark:border-amber-900/40">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="text-xs border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-500/40 dark:text-rose-300 dark:hover:bg-rose-950/40"
                        onClick={() => openCancelModal(p)}
                      >
                        <XCircle className="h-3.5 w-3.5 mr-1.5" />
                        Cancelar fatura
                      </Button>

                      {canPayOnline && (
                        <Button
                          type="button"
                          size="sm"
                          className="text-xs font-semibold"
                          onClick={() => openPayModal(p)}
                        >
                          <CreditCard className="h-3.5 w-3.5 mr-1.5" />
                          Pagar agora
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Histórico Financeiro */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Histórico de Cobranças e Pagamentos
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-xs text-[#737373] dark:text-[#A6A6A6]">
              Carregando pagamentos...
            </div>
          ) : payments.length > 0 ? (
            <div className="divide-y divide-[#E5E5E5] dark:divide-[#393939]">
              {payments.map((p) => (
                <div
                  key={p.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-sm block text-[#171717] dark:text-[#F5F5F5] truncate">
                      {getInvoiceTitle(p)}
                    </span>
                    <span className="text-[#737373] dark:text-[#A6A6A6]">
                      {formatDate(p.createdAt)} • {formatPaymentMethod(p.method)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <span className="font-bold text-sm font-mono text-[#171717] dark:text-[#F5F5F5]">
                      {p.amountCents === 0
                        ? "Gratuito"
                        : formatBRL(p.amountCents)}
                    </span>
                    {getHistoryStatusBadge(p)}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center text-xs text-[#737373] dark:text-[#A6A6A6]">
              Nenhum pagamento registrado até o momento.
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal de Pagamento da Fatura — Minimalista e Direto ao Checkout */}
      {payModalInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pay-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#171717] shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-[#E5E5E5] dark:border-[#2C2C2C]">
              <h3
                id="pay-modal-title"
                className="text-base font-bold text-[#171717] dark:text-[#F5F5F5]"
              >
                Pagar Fatura em Aberto
              </h3>
              <p className="text-xs text-[#737373] dark:text-[#A6A6A6] mt-0.5">
                {getInvoiceTitle(payModalInvoice)} •{" "}
                <strong className="font-mono text-[#171717] dark:text-[#F5F5F5]">
                  {formatBRL(payModalInvoice.amountCents)}
                </strong>
              </p>
            </div>

            <div className="p-5 space-y-4">
              {onlineGateways.length > 0 ? (
                <div className="space-y-2.5">
                  <label className="text-xs font-semibold text-[#171717] dark:text-[#E5E5E5] block">
                    Escolha como deseja pagar:
                  </label>
                  <div className="space-y-2">
                    {onlineGateways.map((gw) => {
                      const active = selectedGateway === gw.provider;
                      return (
                        <button
                          key={gw.provider}
                          type="button"
                          disabled={isGeneratingPay}
                          onClick={() => {
                            setSelectedGateway(gw.provider);
                            triggerInvoiceCheckout(payModalInvoice, gw.provider);
                          }}
                          className={`w-full p-3 rounded-xl border flex items-center gap-3.5 text-left transition-all cursor-pointer ${
                            active
                              ? "border-[var(--primary)] bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/40"
                              : "border-[#E5E5E5] dark:border-[#333333] hover:border-[var(--primary)]/50 bg-transparent"
                          }`}
                        >
                          {/* Logo original à esquerda */}
                          <PaymentProviderLogo
                            provider={gw.provider}
                            variant="icon"
                            className="w-10 h-10 shrink-0"
                          />

                          {/* Dizeres à direita */}
                          <div className="min-w-0 flex-1">
                            <span className="block text-sm font-bold text-[#171717] dark:text-[#F5F5F5] truncate">
                              {gw.name}
                            </span>
                            <span className="block text-[11px] text-[#737373] dark:text-[#A6A6A6]">
                              Pix ou Cartão de Crédito
                            </span>
                          </div>

                          <span
                            className={`w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center ${
                              active
                                ? "border-[var(--primary)]"
                                : "border-[#D4D4D4] dark:border-[#525252]"
                            }`}
                          >
                            {active && (
                              <span className="w-2 h-2 rounded-full bg-[var(--primary)]" />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <Alert variant="warning" className="text-xs">
                  Nenhum meio de pagamento online está configurado pelo
                  consultório no momento.
                </Alert>
              )}

              {payModalError && (
                <Alert variant="destructive" className="text-xs">
                  {payModalError}
                </Alert>
              )}

              {/* Rodapé limpo: Fechar + PAGAR */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="text-xs px-4 h-10"
                  onClick={closePayModal}
                >
                  Fechar
                </Button>

                {isGeneratingPay ? (
                  <Button
                    type="button"
                    size="sm"
                    disabled
                    className="text-xs font-bold px-6 h-10 min-w-[130px]"
                  >
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    Carregando...
                  </Button>
                ) : payCheckout?.checkoutUrl ? (
                  <a
                    href={payCheckout.checkoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-wide text-white bg-[var(--primary)] hover:opacity-95 px-6 h-10 min-w-[130px] rounded-xl shadow-xs transition-opacity"
                  >
                    <span>Pagar</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    disabled={!selectedGateway}
                    className="text-xs font-bold uppercase tracking-wide px-6 h-10 min-w-[130px]"
                    onClick={() => {
                      if (selectedGateway) {
                        triggerInvoiceCheckout(payModalInvoice, selectedGateway);
                      }
                    }}
                  >
                    Pagar
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Cancelamento da Fatura */}
      {cancelModalInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#171717] shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-[#E5E5E5] dark:border-[#2C2C2C]">
              <h3
                id="cancel-modal-title"
                className="text-base font-bold text-[#171717] dark:text-[#F5F5F5]"
              >
                Cancelar Fatura em Aberto?
              </h3>
              <p className="text-xs text-[#737373] dark:text-[#A6A6A6] mt-1">
                {getInvoiceTitle(cancelModalInvoice)} •{" "}
                <strong className="font-mono">
                  {formatBRL(cancelModalInvoice.amountCents)}
                </strong>
              </p>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/40 text-xs text-rose-800 dark:text-rose-200 leading-relaxed">
                {cancelModalInvoice.appointment &&
                (cancelModalInvoice.appointment.status === "CONFIRMED" ||
                  cancelModalInvoice.appointment.status ===
                    "PENDING_CONFIRMATION")
                  ? "Ao cancelar esta fatura, o agendamento vinculado também será cancelado e o horário voltará a ficar disponível na agenda do profissional."
                  : "Esta cobrança pendente será cancelada definitivamente e removida da sua lista de faturas em aberto."}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#171717] dark:text-[#E5E5E5] block">
                  Motivo do cancelamento (opcional)
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Ex: Preciso remarcar para outro dia ou desisti do agendamento."
                  className="w-full text-xs p-2.5 rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#141414] text-[#171717] dark:text-[#F5F5F5] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                />
              </div>

              {cancelModalError && (
                <Alert variant="destructive" className="text-xs">
                  {cancelModalError}
                </Alert>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="text-xs"
                  disabled={isCancelling}
                  onClick={() => setCancelModalInvoice(null)}
                >
                  Voltar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  className="text-xs"
                  disabled={isCancelling}
                  onClick={handleConfirmCancelInvoice}
                >
                  {isCancelling ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                      Cancelando...
                    </>
                  ) : (
                    <>
                      <XCircle className="h-3.5 w-3.5 mr-1.5" />
                      Confirmar cancelamento
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
