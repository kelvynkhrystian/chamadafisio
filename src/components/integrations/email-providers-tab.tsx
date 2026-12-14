"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import {
  EMAIL_PROVIDERS_META,
  EMAIL_PROVIDER_ORDER,
  type EmailProviderDTO,
  type EmailProviderKey,
  type EmailRouterSummaryDTO,
} from "@/lib/email/types";
import {
  AlertTriangle,
  Check,
  ChevronRight,
  History,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wifi,
} from "pulsoicon-react";
import { cn } from "@/lib/utils";

export function EmailProviderEmblem({
  providerKey,
  size = "md",
}: {
  providerKey: EmailProviderKey;
  size?: "sm" | "md" | "lg";
}) {
  const sizeCls =
    size === "lg"
      ? "h-12 w-12 text-base rounded-2xl"
      : size === "sm"
      ? "h-8 w-8 text-xs rounded-lg"
      : "h-10 w-10 text-sm rounded-xl";

  const styles: Record<EmailProviderKey, { bg: string; label: string }> = {
    GMAIL: {
      bg: "bg-gradient-to-br from-[#EA4335] via-[#FBBC05] to-[#4285F4] text-white shadow-sm",
      label: "G",
    },
    BREVO: {
      bg: "bg-[#0B996E]/15 text-[#0B996E] dark:text-[#2DD4A4] border border-[#0B996E]/30",
      label: "Br",
    },
    MAILJET: {
      bg: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30",
      label: "Mj",
    },
    RESEND: {
      bg: "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 border border-neutral-700/30",
      label: "Re",
    },
    MAILGUN: {
      bg: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30",
      label: "Mg",
    },
    CUSTOM_SMTP: {
      bg: "bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/30",
      label: "@",
    },
  };

  const st = styles[providerKey] || styles.CUSTOM_SMTP;

  return (
    <div
      className={cn(
        "font-bold flex items-center justify-center shrink-0 select-none tracking-tight",
        sizeCls,
        st.bg
      )}
      aria-hidden="true"
    >
      {st.label}
    </div>
  );
}

function getHealthPill(provider: EmailProviderDTO) {
  if (!provider.isConfigured) {
    return {
      label: "Não configurado",
      cls: "bg-neutral-100 text-neutral-600 border-neutral-200 dark:bg-[#222222] dark:text-[#999999] dark:border-[#333333]",
    };
  }
  if (provider.limitReached && provider.isEnabled) {
    return {
      label: "Limite atingido",
      cls: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30",
    };
  }
  if (provider.healthStatus === "CONNECTED") {
    return {
      label: "Conectado",
      cls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
    };
  }
  if (
    provider.healthStatus === "INVALID_AUTH" ||
    provider.healthStatus === "CONNECTION_FAILED" ||
    provider.healthStatus === "SERVICE_UNAVAILABLE"
  ) {
    return {
      label: "Erro SMTP",
      cls: "bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/25",
    };
  }
  return {
    label: "Pronto p/ testar",
    cls: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25",
  };
}

export interface EmailProvidersTabProps {
  refreshSignal?: number;
  emailEnabled?: boolean;
  onToggleEmailEnabled?: (next: boolean) => void;
  onVerifyEmail?: () => void;
  isVerifyingEmail?: boolean;
  isSavingEmail?: boolean;
  emailDirty?: boolean;
  emailFeedback?: { type: "success" | "error" | "info"; text: string } | null;
}

export function EmailProvidersTab({
  refreshSignal = 0,
  emailEnabled = true,
  onToggleEmailEnabled,
  onVerifyEmail,
  isVerifyingEmail = false,
  isSavingEmail = false,
  emailDirty = false,
  emailFeedback = null,
}: EmailProvidersTabProps) {
  const router = useRouter();
  const [providers, setProviders] = useState<EmailProviderDTO[]>([]);
  const [summary, setSummary] = useState<EmailRouterSummaryDTO | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [updatingKey, setUpdatingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  const fetchProviders = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const res = await fetch("/api/admin/integrations/email/providers", {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Não foi possível carregar os provedores de e-mail.");
      }
      setProviders(data.providers || []);
      setSummary(data.summary || null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao carregar provedores de e-mail.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProviders();
  }, [fetchProviders, refreshSignal]);

  // Fecha o modal com ESC
  useEffect(() => {
    if (!isAddModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsAddModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isAddModalOpen]);

  const handleQuickUpdate = async (
    providerKey: EmailProviderKey,
    patch: { isEnabled?: boolean; enforceDailyLimit?: boolean }
  ) => {
    const busyId = `${providerKey}:${patch.isEnabled !== undefined ? "enabled" : "limit"}`;
    setUpdatingKey(busyId);
    setError(null);
    setFeedback(null);

    setProviders((prev) =>
      prev.map((p) => (p.providerKey === providerKey ? { ...p, ...patch } : p))
    );

    try {
      const res = await fetch("/api/admin/integrations/email/providers", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerKey,
          ...patch,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Falha ao atualizar provedor de e-mail.");
      }

      if (Array.isArray(data.providers)) setProviders(data.providers);
      if (data.summary) setSummary(data.summary);

      const meta = EMAIL_PROVIDERS_META[providerKey];
      if (patch.isEnabled !== undefined) {
        setFeedback(
          patch.isEnabled
            ? `${meta.name} ativado no roteamento de e-mails.`
            : `${meta.name} desativado do roteamento.`
        );
      } else if (patch.enforceDailyLimit !== undefined) {
        setFeedback(
          patch.enforceDailyLimit
            ? `Limite diário ativado para ${meta.name}.`
            : `Limite diário desativado para ${meta.name} (envios sem trava).`
        );
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao salvar alteração.");
      await fetchProviders();
    } finally {
      setUpdatingKey(null);
    }
  };

  const orderedProviders = EMAIL_PROVIDER_ORDER.map((key) =>
    providers.find((p) => p.providerKey === key)
  ).filter((p): p is EmailProviderDTO => Boolean(p));

  const usagePercent =
    summary && summary.totalDailyLimit > 0
      ? Math.min(100, Math.round((summary.totalSentToday / summary.totalDailyLimit) * 100))
      : 0;

  return (
    <>
      <div className="rounded-2xl border border-[#E5E5E5] dark:border-[#262626] bg-white dark:bg-[#141414] overflow-hidden shadow-sm">
        {/* ==================== 1. CABEÇALHO PRINCIPAL ==================== */}
        <div className="p-5 sm:p-6 border-b border-[#E5E5E5] dark:border-[#262626] space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center shrink-0">
                <Mail className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-bold text-[#171717] dark:text-[#F5F5F5]">
                    E-mail &amp; Roteamento entre Múltiplos Provedores Gratuitos
                  </h2>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25">
                    Custo R$ 0
                  </span>
                </div>
                <p className="text-xs text-[#666666] dark:text-[#999999] leading-relaxed max-w-3xl">
                  Ative <strong>Google / Gmail (500/dia)</strong>, <strong>Brevo (300/dia)</strong>,{" "}
                  <strong>Mailjet (200/dia)</strong>, <strong>Resend (100/dia)</strong> e{" "}
                  <strong>Mailgun (100/dia)</strong>. Os disparos são distribuídos automaticamente com contagem diária e failover.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap shrink-0">
              {onToggleEmailEnabled && (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#FAFAFA] dark:bg-[#1A1A1A]">
                  <span className="text-xs font-medium text-[#525252] dark:text-[#CCCCCC]">
                    {emailEnabled ? "Canal ativo" : "Canal pausado"}
                  </span>
                  <ToggleSwitch
                    checked={emailEnabled}
                    onChange={onToggleEmailEnabled}
                    label="Ativar ou pausar envios de e-mail"
                  />
                </div>
              )}

              <Link
                href="/admin/lembretes/registros?channel=EMAIL"
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold border border-[#E5E5E5] dark:border-[#2C2C2C] bg-white dark:bg-[#1A1A1A] text-[#171717] dark:text-[#F5F5F5] hover:border-[var(--primary)] hover:text-[var(--primary)] transition-colors"
                title="Abrir histórico de e-mails enviados"
              >
                <History className="h-3.5 w-3.5 text-[var(--primary)]" />
                <span>Registros</span>
              </Link>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={fetchProviders}
                disabled={isLoading || updatingKey !== null}
                className="h-9 text-xs gap-1.5 rounded-xl"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", isLoading && "animate-spin")} />
                <span>Atualizar</span>
              </Button>

              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setIsAddModalOpen(true)}
                className="h-9 px-3.5 text-xs gap-1.5 rounded-xl shadow-xs"
              >
                <Plus className="h-4 w-4" />
                <span>Adicionar Provedor</span>
              </Button>
            </div>
          </div>

          {/* ==================== 2. VERIFICAR CONEXÃO ==================== */}
          {onVerifyEmail && (
            <div className="rounded-xl border border-[#E5E5E5] dark:border-[#262626] bg-[#FAFAFA] dark:bg-[#191919] p-3.5 sm:p-4 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                {onVerifyEmail && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onVerifyEmail}
                    disabled={isVerifyingEmail || isSavingEmail || !emailEnabled || emailDirty}
                    className="h-10 text-xs gap-2 rounded-xl bg-white dark:bg-[#141414] shrink-0"
                  >
                    {isVerifyingEmail ? (
                      <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                    ) : (
                      <Wifi className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                    )}
                    <span>{isVerifyingEmail ? "Verificando..." : "Verificar Conexão"}</span>
                  </Button>
                )}

              </div>

              {!emailEnabled && (
                <p className="text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    O canal de e-mail está pausado. Ative o canal acima para verificar a conexão.
                  </span>
                </p>
              )}

              {emailFeedback && (
                <Alert
                  variant={
                    emailFeedback.type === "error"
                      ? "destructive"
                      : emailFeedback.type === "info"
                      ? "info"
                      : "success"
                  }
                  className="text-xs"
                >
                  {emailFeedback.text}
                </Alert>
              )}
            </div>
          )}

          {/* ==================== 3. MÉTRICAS CONSOLIDADAS DO POOL ==================== */}
          {summary && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-[#E5E5E5] dark:border-[#262626] bg-[#FAFAFA] dark:bg-[#1A1A1A] px-4 py-3">
                <p className="text-[11px] font-medium text-[#737373] dark:text-[#888888]">
                  Disparos Hoje (Pool Ativo)
                </p>
                <div className="flex items-baseline justify-between gap-2 mt-1">
                  <span className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5] tabular-nums">
                    {summary.totalSentToday}
                    <span className="text-xs font-medium text-[#737373] dark:text-[#888888] ml-1">
                      /{" "}
                      {summary.hasUnlimitedActive
                        ? "Ilimitado"
                        : summary.totalDailyLimit > 0
                        ? `${summary.totalDailyLimit} dia`
                        : "0 ativos"}
                    </span>
                  </span>
                  {summary.totalDailyLimit > 0 && !summary.hasUnlimitedActive && (
                    <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      Restam {summary.totalRemainingToday}
                    </span>
                  )}
                </div>
                {summary.totalDailyLimit > 0 && (
                  <div className="mt-2 h-1.5 w-full rounded-full bg-[#E5E5E5] dark:bg-[#2A2A2A] overflow-hidden">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-300",
                        usagePercent >= 90 ? "bg-amber-500" : "bg-[var(--primary)]"
                      )}
                      style={{ width: `${usagePercent}%` }}
                    />
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#E5E5E5] dark:border-[#262626] bg-[#FAFAFA] dark:bg-[#1A1A1A] px-4 py-3">
                <p className="text-[11px] font-medium text-[#737373] dark:text-[#888888]">
                  Provedores Ativos / Prontos
                </p>
                <p className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5] mt-1 tabular-nums">
                  {summary.readyToSendCount}{" "}
                  <span className="text-xs font-medium text-[#737373] dark:text-[#888888]">
                    de {summary.totalProviders} na lista
                  </span>
                </p>
                <p className="text-[11px] text-[#737373] dark:text-[#888888] mt-1">
                  {summary.readyToSendCount > 0
                    ? "Roteamento automático em operação"
                    : "Clique em Configurar ou + Adicionar Provedor"}
                </p>
              </div>

              <div className="rounded-xl border border-[#E5E5E5] dark:border-[#262626] bg-[#FAFAFA] dark:bg-[#1A1A1A] px-4 py-3">
                <p className="text-[11px] font-medium text-[#737373] dark:text-[#888888]">
                  Capacidade Gratuita Combinada
                </p>
                <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                  {summary.freePoolPotentialDaily.toLocaleString("pt-BR")} e-mails/dia
                </p>
                <p className="text-[11px] text-[#737373] dark:text-[#888888] mt-1">
                  Google (500) + Brevo (300) + Mailjet (200) + Resend (100) + Mailgun (100)
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Alertas locais de ação nos provedores */}
        {(error || feedback) && (
          <div className="px-5 pt-4 space-y-2">
            {error && (
              <Alert variant="destructive" className="text-xs">
                {error}
              </Alert>
            )}
            {feedback && (
              <Alert variant="success" className="text-xs">
                {feedback}
              </Alert>
            )}
          </div>
        )}

        {/* ==================== 4. LISTA EM LINHA DOS PROVEDORES ==================== */}
        {isLoading ? (
          <div className="flex items-center justify-center py-12 text-xs text-[#737373] dark:text-[#888888]">
            <Loader2 className="h-4 w-4 animate-spin mr-2 text-[var(--primary)]" />
            Carregando provedores de e-mail...
          </div>
        ) : (
          <div className="divide-y divide-[#EBEBEB] dark:divide-[#242424]">
            {/* Cabeçalho das colunas em desktop */}
            <div className="hidden lg:grid lg:grid-cols-[minmax(250px,1.5fr)_minmax(190px,1fr)_auto_auto_auto] items-center gap-4 px-5 py-2.5 bg-[#FAFAFA] dark:bg-[#181818] text-[11px] font-semibold uppercase tracking-wider text-[#737373] dark:text-[#888888]">
              <span>Provedor</span>
              <span>Contador Diário</span>
              <span className="text-center w-24">Limite Diário</span>
              <span className="text-center w-20">Ativar</span>
              <span className="text-right w-32">Configuração</span>
            </div>

            {orderedProviders.map((provider) => {
              const meta = EMAIL_PROVIDERS_META[provider.providerKey];
              const healthPill = getHealthPill(provider);
              const pct =
                provider.dailyLimit > 0
                  ? Math.min(100, Math.round((provider.sentTodayCount / provider.dailyLimit) * 100))
                  : 0;

              return (
                <div
                  key={provider.providerKey}
                  className={cn(
                    "px-5 py-4 transition-colors",
                    "hover:bg-[#FAFAFA] dark:hover:bg-[#191919]",
                    "flex flex-col lg:grid lg:grid-cols-[minmax(250px,1.5fr)_minmax(190px,1fr)_auto_auto_auto] lg:items-center gap-4",
                    !provider.isEnabled && "opacity-90"
                  )}
                >
                  {/* Coluna 1: Identidade do Provedor */}
                  <div className="flex items-center gap-3.5 min-w-0">
                    <EmailProviderEmblem providerKey={provider.providerKey} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-[#171717] dark:text-[#F5F5F5] truncate">
                          {meta.name}
                        </span>
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--primary)]/10 text-[var(--primary)] border border-[var(--primary)]/20 shrink-0">
                          {meta.freeTierLabel}
                        </span>
                        <span
                          className={cn(
                            "text-[10px] font-semibold px-2 py-0.5 rounded-md border shrink-0",
                            healthPill.cls
                          )}
                        >
                          {healthPill.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-[#737373] dark:text-[#888888] truncate">
                        <span className="font-mono truncate">
                          {provider.smtpHost}:{provider.smtpPort}
                        </span>
                        <span>•</span>
                        <span className="truncate">
                          {provider.senderEmail || provider.smtpUser || meta.costBadge}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Coluna 2: Contador Diário + Barra */}
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#171717] dark:text-[#F5F5F5] tabular-nums">
                        {provider.sentTodayCount}{" "}
                        <span className="font-normal text-[#737373] dark:text-[#888888]">
                          / {provider.enforceDailyLimit ? `${provider.dailyLimit} hoje` : "sem limite"}
                        </span>
                      </span>
                      <span
                        className={cn(
                          "text-[11px] font-medium shrink-0",
                          !provider.enforceDailyLimit
                            ? "text-sky-600 dark:text-sky-400"
                            : provider.limitReached
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-emerald-600 dark:text-emerald-400"
                        )}
                      >
                        {!provider.enforceDailyLimit
                          ? "Livre"
                          : provider.limitReached
                          ? "Esgotado"
                          : `Restam ${provider.remainingToday}`}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#EAEAEA] dark:bg-[#262626] overflow-hidden">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-300",
                          !provider.enforceDailyLimit
                            ? "bg-sky-500/70"
                            : provider.limitReached
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                        )}
                        style={{
                          width: provider.enforceDailyLimit
                            ? `${pct}%`
                            : provider.sentTodayCount > 0
                            ? "35%"
                            : "0%",
                        }}
                      />
                    </div>
                  </div>

                  {/* Controles + Botão Configurar */}
                  <div className="flex items-center justify-between lg:contents gap-4 pt-2 lg:pt-0 border-t lg:border-t-0 border-[#F0F0F0] dark:border-[#222222]">
                    {/* Toggle Limite Diário */}
                    <div className="flex items-center lg:flex-col lg:justify-center gap-2 lg:gap-1 lg:w-24">
                      <span className="text-[11px] font-medium text-[#666666] dark:text-[#999999] lg:hidden">
                        Limite diário
                      </span>
                      <ToggleSwitch
                        checked={provider.enforceDailyLimit}
                        disabled={updatingKey === `${provider.providerKey}:limit`}
                        onChange={(val) =>
                          handleQuickUpdate(provider.providerKey, { enforceDailyLimit: val })
                        }
                        label={`Ativar ou desativar limite diário de ${meta.name}`}
                      />
                      <span className="hidden lg:block text-[10px] text-[#737373] dark:text-[#888888]">
                        {provider.enforceDailyLimit ? "Com limite" : "Sem limite"}
                      </span>
                    </div>

                    {/* Toggle Ativar / Desativar */}
                    <div className="flex items-center lg:flex-col lg:justify-center gap-2 lg:gap-1 lg:w-20">
                      <span className="text-[11px] font-medium text-[#666666] dark:text-[#999999] lg:hidden">
                        Ativo
                      </span>
                      <ToggleSwitch
                        checked={provider.isEnabled}
                        disabled={updatingKey === `${provider.providerKey}:enabled`}
                        onChange={(val) =>
                          handleQuickUpdate(provider.providerKey, { isEnabled: val })
                        }
                        label={`Ativar ou desativar ${meta.name}`}
                      />
                      <span className="hidden lg:block text-[10px] text-[#737373] dark:text-[#888888]">
                        {provider.isEnabled ? "Ativo" : "Inativo"}
                      </span>
                    </div>

                    {/* Botão Configurar */}
                    <div className="flex items-center justify-end lg:w-32 shrink-0">
                      <Link
                        href={`/admin/integracoes/email/${provider.slug}`}
                        className={cn(
                          "inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-semibold transition-all border",
                          provider.isConfigured
                            ? "bg-[#F5F5F5] dark:bg-[#1F1F1F] text-[#171717] dark:text-[#F5F5F5] border-[#E0E0E0] dark:border-[#333333] hover:border-[var(--primary)] hover:text-[var(--primary)]"
                            : "bg-[var(--primary)]/10 text-[var(--primary)] border-[var(--primary)]/30 hover:bg-[var(--primary)] hover:text-white"
                        )}
                      >
                        <span>Configurar</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Rodapé */}
        <div className="px-5 py-3.5 bg-[#FAFAFA] dark:bg-[#181818] border-t border-[#E5E5E5] dark:border-[#262626] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[#666666] dark:text-[#888888]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              Credenciais protegidas com criptografia AES-256-GCM e preservadas nos backups completos do sistema.
            </span>
          </div>
          {summary && summary.activeCount > 0 && summary.readyToSendCount === 0 && (
            <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-medium shrink-0">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Configure as credenciais do provedor ativado para iniciar os envios.</span>
            </div>
          )}
        </div>
      </div>

      {/* ==================== MODAL: ADICIONAR / CONFIGURAR PROVEDOR ==================== */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-email-provider-modal-title"
          onClick={() => setIsAddModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl border border-[#E5E5E5] dark:border-[#2A2A2A] bg-white dark:bg-[#141414] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header do Modal */}
            <div className="px-6 py-5 border-b border-[#E5E5E5] dark:border-[#262626] flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[var(--primary)]" />
                  <h3
                    id="add-email-provider-modal-title"
                    className="text-base font-bold text-[#171717] dark:text-[#F5F5F5]"
                  >
                    Adicionar Provedor de E-mail
                  </h3>
                </div>
                <p className="text-xs text-[#666666] dark:text-[#999999]">
                  Escolha qual provedor deseja configurar para somar à sua cota gratuita diária (custo R$ 0).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-[#737373] hover:text-[#171717] dark:hover:text-white hover:bg-[#F5F5F5] dark:hover:bg-[#222222] transition-colors text-lg leading-none"
                aria-label="Fechar modal"
              >
                &times;
              </button>
            </div>

            {/* Lista de Opções no Modal */}
            <div className="p-4 sm:p-5 max-h-[70vh] overflow-y-auto space-y-2.5">
              {EMAIL_PROVIDER_ORDER.map((key) => {
                const meta = EMAIL_PROVIDERS_META[key];
                const existing = providers.find((p) => p.providerKey === key);
                const isConfigured = Boolean(existing?.isConfigured);

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setIsAddModalOpen(false);
                      router.push(`/admin/integracoes/email/${meta.slug}`);
                    }}
                    className={cn(
                      "w-full text-left p-3.5 rounded-xl border transition-all flex items-center justify-between gap-3.5 group",
                      "border-[#E5E5E5] dark:border-[#262626] bg-[#FAFAFA] dark:bg-[#191919]",
                      "hover:border-[var(--primary)] hover:bg-[var(--primary)]/5 dark:hover:bg-[var(--primary)]/10"
                    )}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <EmailProviderEmblem providerKey={key} />
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-[#171717] dark:text-[#F5F5F5] group-hover:text-[var(--primary)] transition-colors">
                            {meta.name}
                          </span>
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                            {meta.freeTierLabel} grátis
                          </span>
                          {isConfigured && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20">
                              <Check className="h-2.5 w-2.5" />
                              Configurado
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#666666] dark:text-[#999999] line-clamp-1">
                          {meta.tagline}
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] shrink-0">
                      <span>{isConfigured ? "Editar" : "Configurar"}</span>
                      <ChevronRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Footer do Modal */}
            <div className="px-6 py-3.5 border-t border-[#E5E5E5] dark:border-[#262626] bg-[#FAFAFA] dark:bg-[#181818] flex items-center justify-between gap-3">
              <p className="text-[11px] text-[#737373] dark:text-[#888888]">
                Você pode ativar vários provedores ao mesmo tempo no mesmo domínio ou em subdomínios.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsAddModalOpen(false)}
                className="h-8 text-xs rounded-lg shrink-0"
              >
                Fechar
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
