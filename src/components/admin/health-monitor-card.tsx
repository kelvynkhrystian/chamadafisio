"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import {
  Activity,
  RefreshCw,
  Video,
  CreditCard,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Clock,
  Sparkles,
} from "pulsoicon-react";
import { formatDate } from "@/lib/utils";

interface HealthMonitorData {
  enabled: boolean;
  intervalHours: number;
  lastRunAt: string | null;
  lastStatus: string | null;
  lastSummary: string | null;
  preferredVideoProvider: string;
  activeVideoProvider: string;
}

interface HealthMonitorCardProps {
  onRefreshParent?: () => void;
  className?: string;
  mode?: "all" | "video" | "payments";
}

export function HealthMonitorCard({ onRefreshParent, className, mode = "all" }: HealthMonitorCardProps) {
  const [data, setData] = useState<HealthMonitorData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [isToggling, setIsToggling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const fetchStatus = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch("/api/admin/health-monitor");
      const resData = await res.json();
      if (!res.ok) {
        throw new Error(resData.error || "Não foi possível carregar status do monitor.");
      }
      const cfg = resData.config || resData;
      setData({
        enabled: cfg.enabled ?? true,
        intervalHours: cfg.intervalHours ?? 12,
        lastRunAt: cfg.lastRunAt ?? null,
        lastStatus: cfg.lastStatus ?? null,
        lastSummary: resData.lastReport?.summary || cfg.lastSummary || null,
        preferredVideoProvider: cfg.preferredVideoProvider || "GOOGLE_MEET",
        activeVideoProvider: cfg.activeVideoProvider || "PEERJS",
      });
    } catch (err: any) {
      setError(err?.message || "Erro ao consultar status.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const handleToggle = async (nextEnabled: boolean) => {
    if (!data) return;
    setIsToggling(true);
    setError(null);
    setFeedback(null);

    // Otimista
    setData({ ...data, enabled: nextEnabled });

    try {
      const res = await fetch("/api/admin/health-monitor", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: nextEnabled,
          intervalHours: data.intervalHours,
        }),
      });
      const resData = await res.json();
      if (!res.ok) {
        throw new Error(resData.error || "Falha ao alterar monitoramento.");
      }
      setFeedback(
        nextEnabled
          ? "Monitoramento automático a cada 12 horas ativado com sucesso."
          : "Monitoramento automático desativado."
      );
      const cfg = resData.config || resData.settings || {};
      setData((prev) =>
        prev
          ? {
              ...prev,
              enabled: cfg.enabled ?? nextEnabled,
              intervalHours: cfg.intervalHours ?? prev.intervalHours,
            }
          : null
      );
    } catch (err: any) {
      setError(err?.message || "Erro ao atualizar configuração.");
      // Rollback
      fetchStatus();
    } finally {
      setIsToggling(false);
    }
  };

  const handleRunNow = async () => {
    setIsRunning(true);
    setError(null);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/health-monitor/run", {
        method: "POST",
      });
      const resData = await res.json();
      if (!res.ok) {
        throw new Error(resData.error || "Erro ao executar verificação imediata.");
      }

      setFeedback(resData.message || "Verificação de 12h concluída com sucesso.");
      await fetchStatus();
      if (onRefreshParent) {
        onRefreshParent();
      }
    } catch (err: any) {
      setError(err?.message || "Erro durante a execução do monitor.");
    } finally {
      setIsRunning(false);
    }
  };

  const getStatusBadge = (status: string | null) => {
    if (mode === "video") {
      if (status === "FALLBACK_APPLIED") {
        return (
          <Badge variant="warning" className="gap-1.5 px-2.5 py-1 text-xs font-semibold">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Vídeo em Failover Automático</span>
          </Badge>
        );
      }
      return (
        <Badge variant="success" className="gap-1.5 px-2.5 py-1 text-xs font-semibold">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Salas de Teleconsulta Operacionais</span>
        </Badge>
      );
    }

    if (mode === "payments") {
      if (status === "ALL_PAYMENTS_OFFLINE") {
        return (
          <Badge variant="destructive" className="gap-1.5 px-2.5 py-1 text-xs font-semibold">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>Contato direto ativo</span>
          </Badge>
        );
      }
      if (status === "DEGRADED") {
        return (
          <Badge variant="warning" className="gap-1.5 px-2.5 py-1 text-xs font-semibold">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Gateways com Degradação Parcial</span>
          </Badge>
        );
      }
      return (
        <Badge variant="success" className="gap-1.5 px-2.5 py-1 text-xs font-semibold">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Gateways de Pagamento Operacionais</span>
        </Badge>
      );
    }

    switch (status) {
      case "OK":
        return (
          <Badge variant="success" className="gap-1.5 px-2.5 py-1 text-xs font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Todos os Meios Operacionais</span>
          </Badge>
        );
      case "FALLBACK_APPLIED":
        return (
          <Badge variant="warning" className="gap-1.5 px-2.5 py-1 text-xs font-semibold">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Vídeo em Failover Automático</span>
          </Badge>
        );
      case "DEGRADED":
        return (
          <Badge variant="warning" className="gap-1.5 px-2.5 py-1 text-xs font-semibold">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Gateways com Degradação Parcial</span>
          </Badge>
        );
      case "ALL_PAYMENTS_OFFLINE":
        return (
          <Badge variant="destructive" className="gap-1.5 px-2.5 py-1 text-xs font-semibold">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>Contato direto ativo</span>
          </Badge>
        );
      default:
        return (
          <Badge variant="secondary" className="gap-1.5 px-2.5 py-1 text-xs">
            <Activity className="w-3.5 h-3.5" />
            <span>Aguardando 1ª Verificação</span>
          </Badge>
        );
    }
  };

  const cardTitle =
    mode === "video"
      ? "Monitor de Disponibilidade de Teleconsulta (12 Horas)"
      : mode === "payments"
      ? "Monitor de Disponibilidade de Pagamentos (12 Horas)"
      : "Monitor de Disponibilidade a cada 12 Horas";

  const cardDescription =
    mode === "video"
      ? "Verificação periódica autônoma das salas e provedores de vídeo com failover automático e proteção de novas consultas."
      : mode === "payments"
      ? "Verificação periódica autônoma dos gateways de pagamento com failover automático e proteção contra travamentos."
      : "Verificação periódica autônoma das integrações de chamada de vídeo e gateways de pagamento com failover automático e proteção de agenda.";

  const HeaderIcon = mode === "video" ? Video : mode === "payments" ? CreditCard : Activity;

  return (
    <div
      className={`rounded-2xl border border-[#E5E5E5] dark:border-[#262626] bg-white dark:bg-[#141414] p-5 sm:p-6 shadow-xs space-y-5 transition-all ${
        className || ""
      }`}
    >
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#F0F0F0] dark:border-[#222222]">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] border border-[var(--primary)]/20 flex items-center justify-center shrink-0 mt-0.5">
            <HeaderIcon className="w-5 h-5" />
          </div>
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className="text-base font-bold text-[#171717] dark:text-[#F5F5F5] tracking-tight">
                {cardTitle}
              </h3>
              {!isLoading && getStatusBadge(data?.lastStatus ?? null)}
            </div>
            <p className="text-xs text-[#737373] dark:text-[#A6A6A6] leading-relaxed">
              {cardDescription}
            </p>
          </div>
        </div>

        {/* Toggle & Botão de Verificação Imediata */}
        <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[#525252] dark:text-[#A6A6A6]">
              {data?.enabled ?? true ? "Ativo (12h)" : "Pausado"}
            </span>
            <ToggleSwitch
              checked={data?.enabled ?? true}
              onChange={handleToggle}
              disabled={isLoading || isToggling}
              aria-label="Ativar monitor de disponibilidade a cada 12h"
            />
          </div>

          <Button
            size="sm"
            variant="outline"
            onClick={handleRunNow}
            disabled={isLoading || isRunning}
            className="h-9 px-3.5 text-xs font-semibold gap-2 rounded-xl bg-white dark:bg-[#1C1C1C] border-[#E5E5E5] dark:border-[#2E2E2E] hover:bg-[#F9F9F9] dark:hover:bg-[#252525]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRunning ? "animate-spin text-[var(--primary)]" : ""}`} />
            <span>{isRunning ? "Verificando..." : "Verificar Agora"}</span>
          </Button>
        </div>
      </div>

      {/* Alertas contextuais de sucesso ou erro */}
      {error && (
        <div className="p-3.5 rounded-xl border border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300 text-xs flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div className="p-3.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Sumário e Regras de Negócio do Failover */}
      <div className={`grid gap-4 ${mode === "all" ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1"}`}>
        {/* Painel Vídeo (Apenas em mode "all" ou "video") */}
        {(mode === "all" || mode === "video") && (
          <div className="p-4 rounded-xl border border-[#EBEBEB] dark:border-[#242424] bg-[#FAFAFA] dark:bg-[#181818] space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
              <Video className="w-4 h-4 text-[var(--primary)] shrink-0" />
              <span>Resiliência de Vídeo (Cascata Automática)</span>
            </div>
            <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6] leading-relaxed">
              Se o <strong>Google Meet</strong> estiver com credenciais expiradas ou API inacessível, o sistema migra automaticamente para o <strong>Jitsi Meet</strong>. Se o Jitsi estiver offline, a chamada é direcionada para a <strong>Teleconsulta Nativa PSI (WebRTC)</strong>.
            </p>
            <div className="pt-1 flex items-center justify-between text-[11px] text-[#525252] dark:text-[#CCCCCC]">
              <div className="flex items-center gap-2">
                <span className="font-medium text-[#737373] dark:text-[#8E8E8E]">Provedor Ativo:</span>
                <Badge variant="outline" className="text-[10px] uppercase font-bold tracking-wide">
                  {data?.activeVideoProvider || "PEERJS"}
                </Badge>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] text-[#737373]">
                <Clock className="w-3.5 h-3.5" />
                <span>{data?.lastRunAt ? `Última checagem em ${formatDate(data.lastRunAt)}` : "Aguardando 1ª checagem"}</span>
              </div>
            </div>
          </div>
        )}

        {/* Painel Pagamentos (Apenas em mode "all" ou "payments") */}
        {(mode === "all" || mode === "payments") && (
          <div className="p-4 rounded-xl border border-[#EBEBEB] dark:border-[#242424] bg-[#FAFAFA] dark:bg-[#181818] space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
              <CreditCard className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Desativação de Gateways & Contingência</span>
            </div>
            <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6] leading-relaxed">
              Se qualquer gateway de pagamento falhar, ele é desativado para evitar cobranças travadas. Se todos ficarem offline (inclusive o presencial), a página de agendamento exibe um aviso de instabilidade e oferece o contato direto com o consultório.
            </p>
            <div className="pt-1 flex items-center justify-between text-[11px] text-[#525252] dark:text-[#CCCCCC]">
              <div className="flex items-center gap-2">
                <span className="font-medium text-[#737373] dark:text-[#8E8E8E]">Status da Contingência:</span>
                <Badge
                  variant={data?.lastStatus === "ALL_PAYMENTS_OFFLINE" ? "destructive" : "outline"}
                  className="text-[10px] font-semibold"
                >
                  {data?.lastStatus === "ALL_PAYMENTS_OFFLINE" ? "Contato direto ativo" : "Em espera"}
                </Badge>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] text-[#737373]">
                <Clock className="w-3.5 h-3.5" />
                <span>{data?.lastRunAt ? `Última checagem em ${formatDate(data.lastRunAt)}` : "Aguardando 1ª checagem"}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Último Resumo da Execução */}
      {data?.lastSummary && (
        <div className="p-3.5 rounded-xl border border-[#E5E5E5] dark:border-[#262626] bg-[#F7F7F7] dark:bg-[#161616] text-[11px] text-[#525252] dark:text-[#A6A6A6] flex items-start gap-2.5">
          <Sparkles className="w-4 h-4 text-[var(--primary)] shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <span className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
              Último Diagnóstico do Monitor:
            </span>
            <p className="leading-relaxed">{data.lastSummary}</p>
          </div>
        </div>
      )}
    </div>
  );
}
