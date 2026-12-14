"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import {
  PROVIDERS_META,
  PROVIDER_KEY_TO_SLUG,
} from "./payment-provider-form";
import {
  CreditCard,
  ChevronRight,
  Loader2,
  QrCode,
  RefreshCw,
  Store,
  Sparkles,
  ExternalLink,
  Globe,
} from "pulsoicon-react";
import { cn } from "@/lib/utils";
import type { GatewayConfigDTO, PaymentProviderKey } from "@/lib/payments/types";
import { HealthMonitorCard } from "@/components/admin/health-monitor-card";
import { PaymentProviderLogo } from "@/components/payments/payment-provider-logo";
import { GATEWAYS_FEES_DATA } from "@/lib/payments/fees-info";
import { GatewayFeeComparisonModal } from "@/components/payments/gateway-fee-card";

// Ordem dos gateways ativos oficiais com logos originais
const GATEWAY_ORDER: PaymentProviderKey[] = [
  "INFINITEPAY",
  "MERCADO_PAGO",
  "IN_PERSON",
];

// Links diretos para login / portal dos gateways
const GATEWAY_OFFICIAL_LINKS: Partial<Record<PaymentProviderKey, { url: string; label: string }>> = {
  INFINITEPAY: { url: "https://app.infinitepay.io", label: "Conta InfinitePay" },
  MERCADO_PAGO: { url: "https://www.mercadopago.com.br/developers/panel/app", label: "Painel Dev" },
};

export function PaymentsTab() {
  const router = useRouter();
  const [gateways, setGateways] = useState<GatewayConfigDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isComparisonOpen, setIsComparisonOpen] = useState(false);

  // Carrega configurações dos gateways
  const fetchGateways = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const res = await fetch("/api/admin/integrations/payments");
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Não foi possível carregar os gateways de pagamento.");
      }

      setGateways(data.gateways || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao carregar configurações.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchGateways();
  }, [fetchGateways]);

  // Alterna ativação de um gateway diretamente pelo toggle
  const handleToggleGateway = async (providerKey: PaymentProviderKey, nextEnabled: boolean) => {
    setIsUpdating(providerKey);
    setError(null);
    setFeedback(null);

    // Atualização otimista local
    setGateways((prev) =>
      prev.map((g) => (g.providerKey === providerKey ? { ...g, isEnabled: nextEnabled } : g))
    );

    try {
      const res = await fetch("/api/admin/integrations/payments", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerKey,
          isEnabled: nextEnabled,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Falha ao atualizar status do gateway.");
      }

      const providerName = PROVIDERS_META[providerKey]?.name || providerKey;
      setFeedback(
        nextEnabled
          ? `${providerName} foi ativado com sucesso.`
          : `${providerName} foi desativado.`
      );
      await fetchGateways();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao salvar alteração.");
      await fetchGateways(); // reverte estado
    } finally {
      setIsUpdating(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-12 text-[#656565] dark:text-[#A0A0A0] text-xs">
        <Loader2 className="h-5 w-5 animate-spin mr-2 text-[var(--primary)]" />
        Carregando integrações de pagamento...
      </div>
    );
  }

  // Lista ordenada dos gateways com logos oficiais originais
  const orderedGateways = GATEWAY_ORDER.map((key) => {
    const found = gateways.find((g) => g.providerKey === key);
    return {
      key,
      meta: PROVIDERS_META[key],
      data: found,
    };
  }).filter((item): item is { key: PaymentProviderKey; meta: NonNullable<typeof item.meta>; data: typeof item.data } => Boolean(item.meta));

  return (
    <div className="space-y-6">
      {/* Cabeçalho da Aba */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5E5E5] dark:border-[#262626]">
        <div>
          <h2 className="text-base font-bold text-[#171717] dark:text-[#F5F5F5] flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-[var(--primary)]" />
            <span>Gateways e Métodos de Pagamento</span>
          </h2>
          <p className="text-xs text-[#656565] dark:text-[#A0A0A0] mt-0.5">
            Gerencie os provedores disponíveis para os seus pacientes. Múltiplos gateways podem permanecer ativos simultaneamente.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsComparisonOpen(true)}
            className="h-9 text-xs gap-1.5 rounded-xl bg-[var(--primary)]/10 border-[var(--primary)]/30 text-[var(--primary)] hover:bg-[var(--primary)]/20 hover:text-[var(--primary-text,var(--primary))] dark:hover:text-white"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Comparar Taxas</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={fetchGateways}
            disabled={isLoading || isUpdating !== null}
            className="h-9 text-xs gap-1.5 rounded-xl bg-white border-[#E5E5E5] text-[#404040] dark:bg-[#1C1C1C] dark:border-[#2E2E2E] dark:text-[#D4D4D4] hover:text-[var(--primary-text,var(--primary))] dark:hover:text-white hover:bg-[#F4F4F5] dark:hover:bg-[#262626]"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isLoading && "animate-spin")} />
            <span>Atualizar Status</span>
          </Button>
        </div>
      </div>

      {/* Alertas */}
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

      {/* Monitor de Disponibilidade 12h (Específico de Pagamentos) */}
      <HealthMonitorCard mode="payments" onRefreshParent={fetchGateways} />

      {/* Grid Responsivo dos Gateways de Pagamento */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {orderedGateways.map(({ key, meta, data }) => {
          const isEnabled = data?.isEnabled ?? false;
          const isSandbox = data?.isSandbox ?? true;
          const configSlug = PROVIDER_KEY_TO_SLUG[key];

          return (
            <div
              key={key}
              role="button"
              tabIndex={0}
              onClick={() => router.push(`/admin/integracoes/pagamentos/${configSlug}`)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  router.push(`/admin/integracoes/pagamentos/${configSlug}`);
                }
              }}
              className={cn(
                "group relative p-5 rounded-2xl border transition-all duration-200 cursor-pointer select-none flex flex-col justify-between",
                "bg-white border-[#E5E5E5] dark:bg-[#141414] dark:border-[#262626] hover:border-[var(--primary)]/60 hover:bg-[#FAFAFA] dark:hover:bg-[#181818] shadow-sm",
                !isEnabled && "opacity-80 hover:opacity-100"
              )}
            >
              <div className="space-y-4">
                {/* Cabeçalho do Card: Logo Original e Toggle Switch */}
                <div className="flex items-center justify-between gap-3">
                  <PaymentProviderLogo provider={key} variant="icon" />

                  {/* Toggle Switch (Mesmo componente e animação de Horários) */}
                  <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                    <ToggleSwitch
                      checked={isEnabled}
                      disabled={isUpdating === key}
                      onChange={(val) => handleToggleGateway(key, val)}
                      label={`Alternar ativação de ${meta.name}`}
                    />
                  </div>
                </div>

                {/* Nome do Gateway e Badges Lado a Lado */}
                <div className="space-y-1.5">
                  <h3 className="text-sm font-bold text-[#171717] dark:text-[#F5F5F5] group-hover:text-[var(--primary)] transition-colors truncate">
                    {meta.name}
                  </h3>

                  {/* Badges de Status no Topo Lado a Lado */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={cn(
                        "text-[10px] font-semibold px-2 py-0.5 rounded-md border shrink-0",
                        isEnabled
                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25"
                          : "bg-[#F4F4F5] text-[#656565] border-[#E5E5E5] dark:bg-[#222222] dark:text-[#A0A0A0] dark:border-[#333333]"
                      )}
                    >
                      {isEnabled ? "Ativo" : "Inativo"}
                    </span>

                    {key !== "IN_PERSON" && (
                      <span
                        className={cn(
                          "text-[10px] font-semibold px-2 py-0.5 rounded-md border shrink-0",
                          isSandbox
                            ? "bg-amber-500/10 text-amber-800 dark:text-amber-400 border-amber-500/25"
                            : "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/25"
                        )}
                      >
                        {isSandbox ? "Teste" : "Oficial"}
                      </span>
                    )}
                  </div>
                </div>

                {/* Descrição Curta */}
                <p className="text-xs text-[#525252] dark:text-[#A6A6A6] line-clamp-3 leading-relaxed">
                  {meta.shortDesc}
                </p>

                {/* Destaque de Taxas Atualizadas 2025/2026 */}
                {GATEWAYS_FEES_DATA[key] && (
                  <div className="pt-2 border-t border-[#E5E5E5] dark:border-[#222222] flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[10px] font-semibold text-[#525252] bg-[#F4F4F5] px-2 py-0.5 rounded-md border border-[#E5E5E5] dark:text-[#A0A0A0] dark:bg-[#1E1E1E] dark:border-[#2D2D2D]">
                      {GATEWAYS_FEES_DATA[key].summaryBadge}
                    </span>
                    {key === "INFINITEPAY" && (
                      <span className="text-[9px] font-extrabold text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded">
                        PIX GRÁTIS
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Rodapé: Link Direto para o Portal e Ação Configurar */}
              <div className="pt-3 mt-4 border-t border-[#E5E5E5] dark:border-[#222222] flex items-center justify-between text-xs font-medium">
                {GATEWAY_OFFICIAL_LINKS[key] ? (
                  <a
                    href={GATEWAY_OFFICIAL_LINKS[key]?.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1 text-[11px] text-[#656565] dark:text-[#A0A0A0] hover:text-[var(--primary)] transition-colors py-0.5"
                    title={`Abrir ${GATEWAY_OFFICIAL_LINKS[key]?.label} em nova aba`}
                  >
                    <Globe className="w-3.5 h-3.5 text-[#666]" />
                    <span>{GATEWAY_OFFICIAL_LINKS[key]?.label}</span>
                    <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                  </a>
                ) : (
                  <span className="text-[11px] text-[#555]">Recebimento Direto</span>
                )}

                <div className="flex items-center gap-1 text-[#525252] dark:text-[#A3A3A3] group-hover:text-[var(--primary-text,var(--primary))] dark:hover:text-white transition-colors">
                  <span>Configurar</span>
                  <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 text-[#777777] group-hover:text-[var(--primary-text,var(--primary))] dark:hover:text-white" />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Provedor em Breve */}
      <div className="p-4 rounded-2xl border border-dashed border-[#D4D4D4] bg-[#F4F4F5] dark:border-[#2A2A2A] dark:bg-[#121212]/70 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <PaymentProviderLogo provider="PAGBANK" variant="icon" className="grayscale opacity-70" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold text-[#404040] dark:text-[#D4D4D4]">PagBank / PagSeguro</span>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-800 dark:text-amber-400 border border-amber-500/25">
                Em breve
              </span>
            </div>
            <p className="text-xs text-[#626262] dark:text-[#A0A0A0] mt-0.5">
              Disponível em uma próxima atualização. Utilize InfinitePay, Mercado Pago ou Pagamento Presencial.
            </p>
          </div>
        </div>
      </div>

      {/* Modal de Comparativo Geral de Taxas */}
      <GatewayFeeComparisonModal
        isOpen={isComparisonOpen}
        onClose={() => setIsComparisonOpen(false)}
      />
    </div>
  );
}
