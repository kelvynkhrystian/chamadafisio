"use client";

import React, { useState } from "react";
import {
  CreditCard,
  CheckCircle2,
  HelpCircle,
  Sparkles,
  Zap,
  Clock,
  ArrowRight,
  ShieldCheck,
  ChevronDown,
  Info,
} from "pulsoicon-react";
import { PixBadgeIcon } from "./payment-provider-logo";
import { GATEWAYS_FEES_DATA, type GatewayFeeStructure } from "@/lib/payments/fees-info";
import type { PaymentProviderKey } from "@/lib/payments/types";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface GatewayFeeCardProps {
  providerKey: PaymentProviderKey;
  className?: string;
}

export function GatewayFeeCard({ providerKey, className }: GatewayFeeCardProps) {
  const feeData = GATEWAYS_FEES_DATA[providerKey];
  const [showInstallments, setShowInstallments] = useState(false);

  if (!feeData) return null;

  return (
    <div
      className={cn(
        "rounded-2xl border border-slate-200 dark:border-[#2C2C2C] bg-gradient-to-b from-white to-slate-50/50 dark:from-[#1A1A1A] dark:to-[#141414] p-5 shadow-xs space-y-4",
        className
      )}
    >
      {/* Cabeçalho do Card de Taxas */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-100 dark:border-[#2A2A2A]">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <span>Taxas Oficiais e Prazos Atualizados</span>
              <Badge variant="outline" className="text-[10px] font-semibold text-[var(--primary)] border-[var(--primary)]/30">
                Oficial 2025/2026
              </Badge>
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Valores aplicados pelo processador sobre as cobranças no consultório
            </p>
          </div>
        </div>

        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 self-start sm:self-auto">
          {feeData.monthlyFee}
        </span>
      </div>

      {/* Grid de Taxas: Pix vs Cartão à Vista vs Parcelado */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Bloco PIX */}
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#262626] bg-white dark:bg-[#181818] space-y-2 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <PixBadgeIcon className="w-3.5 h-3.5" />
                <span>Pix Instantâneo</span>
              </span>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                {feeData.pixRelease}
              </span>
            </div>
            <div className="mt-2 text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              {feeData.pixRate}
            </div>
          </div>
          <p className="text-[10px] text-slate-500 leading-relaxed pt-1 border-t border-slate-100 dark:border-[#222]">
            {providerKey === "INFINITEPAY"
              ? "100% isento! O valor integral do atendimento cai na sua conta."
              : providerKey === "IN_PERSON"
              ? "Recebimento direto via chave do consultório, sem intermediários."
              : "Taxa padrão cobrada pelo gateway para emissão do QR Code dinâmico."}
          </p>
        </div>

        {/* Bloco CARTÃO À VISTA */}
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#262626] bg-white dark:bg-[#181818] space-y-2 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-slate-500" />
                <span>Cartão à Vista</span>
              </span>
            </div>
            <div className="mt-2 text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              {feeData.creditSightRate}
            </div>
          </div>
          <div className="space-y-1 text-[10px] text-slate-500 pt-1 border-t border-slate-100 dark:border-[#222]">
            {feeData.creditSightOptions.map((opt) => (
              <div key={opt.term} className="flex items-center justify-between">
                <span>{opt.term}:</span>
                <span className="font-bold text-slate-700 dark:text-slate-300">{opt.rate}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Bloco CARTÃO PARCELADO */}
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#262626] bg-white dark:bg-[#181818] space-y-2 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-500" />
                <span>Cartão Parcelado</span>
              </span>
              <span className="text-[10px] text-slate-400 font-semibold">Até 12x</span>
            </div>
            <div className="mt-2 text-sm font-bold text-slate-900 dark:text-white tracking-tight">
              {feeData.creditInstallmentRate}
            </div>
          </div>
          <div className="pt-1 border-t border-slate-100 dark:border-[#222]">
            {feeData.creditInstallmentExamples && (
              <div className="space-y-0.5 text-[10px] text-slate-500">
                {feeData.creditInstallmentExamples.map((ex) => (
                  <div key={ex.installments} className="flex items-center justify-between">
                    <span>{ex.installments}:</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300">{ex.rate}</span>
                  </div>
                ))}
              </div>
            )}
            {!feeData.creditInstallmentExamples && (
              <p className="text-[10px] text-slate-500 leading-relaxed">
                Repassável ao paciente ou absorvido pelo consultório.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* O que você precisa para funcionar no Cartão e Pix */}
      <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#181818] border border-slate-200 dark:border-[#262626] space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>O que você precisa para fazer funcionar no Cartão e Pix:</span>
        </div>
        <div className="grid grid-cols-1 gap-2">
          {feeData.minimumRequirements.map((req, idx) => (
            <div key={idx} className="flex items-start gap-2 text-xs">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
              <div>
                <span className="font-semibold text-slate-800 dark:text-slate-200">{req.title}: </span>
                <span className="text-[11px] text-slate-600 dark:text-slate-400">{req.desc}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Dica de Especialista & Recomendação */}
      <div className="p-3 rounded-xl bg-[var(--primary)]/5 border border-[var(--primary)]/20 text-[11px] text-slate-600 dark:text-slate-300 flex items-start gap-2.5">
        <Sparkles className="w-4 h-4 text-[var(--primary)] shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <span className="font-bold text-slate-900 dark:text-slate-100">Indicação Chamada PSI: </span>
          <span className="leading-relaxed">{feeData.recommendation}</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Tabela Comparativa de Taxas entre todos os Gateways
 */
export function GatewayFeeComparisonModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  if (!isOpen) return null;

  const providers: PaymentProviderKey[] = ["INFINITEPAY", "MERCADO_PAGO", "IN_PERSON"];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-[#141414] border border-[#2E2E2E] text-white rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-6 shadow-2xl">
        <div className="flex items-center justify-between pb-3 border-b border-[#262626]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Comparativo Geral de Taxas dos Gateways</h2>
              <p className="text-xs text-[#8E8E8E]">Atualizado 2025/2026 para consultórios e clínicas</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#888] hover:text-white text-xs font-bold px-3 py-1.5 rounded-lg bg-[#222] hover:bg-[#2A2A2A] transition-colors"
          >
            Fechar
          </button>
        </div>

        {/* Tabela Comparativa */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#2A2A2A] text-left text-[#A0A0A0]">
                <th className="py-2.5 px-3">Gateway</th>
                <th className="py-2.5 px-3">Taxa Pix</th>
                <th className="py-2.5 px-3">Cartão à Vista</th>
                <th className="py-2.5 px-3">Cartão até 12x</th>
                <th className="py-2.5 px-3">O que precisa pra ativar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#222]">
              {providers.map((p) => {
                const data = GATEWAYS_FEES_DATA[p];
                return (
                  <tr key={p} className="hover:bg-[#1A1A1A] transition-colors">
                    <td className="py-3 px-3 font-bold text-white">
                      <div className="flex items-center gap-2">
                        <span>{data.name}</span>
                        {p === "INFINITEPAY" && (
                          <span className="text-[9px] bg-emerald-500/20 text-emerald-400 font-extrabold px-1.5 py-0.2 rounded">
                            MAIS ECONÔMICA
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span className={cn("font-bold", p === "INFINITEPAY" ? "text-emerald-400 text-sm" : "text-white")}>
                        {data.pixRate}
                      </span>
                      <div className="text-[10px] text-[#888]">{data.pixRelease}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-bold text-white">{data.creditSightRate}</span>
                      <div className="text-[10px] text-[#888]">{data.creditSightRelease}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-medium text-[#CCC]">{data.creditInstallmentRate}</span>
                    </td>
                    <td className="py-3 px-3 text-[11px] text-[#999]">
                      {p === "INFINITEPAY" && <strong className="text-white">Apenas sua InfiniteTag ($handle)</strong>}
                      {p === "MERCADO_PAGO" && "Apenas seu Access Token"}
                      {p === "PAGBANK" && "Apenas o Token da API v4"}
                      {p === "IN_PERSON" && "Nenhum (pronto para uso)"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Resumo de Recomendação */}
        <div className="p-4 rounded-xl bg-[#1A1A1A] border border-[#2A2A2A] text-xs text-[#CCC] space-y-2">
          <div className="font-bold text-white flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-400" />
            <span>Qual escolher no seu consultório?</span>
          </div>
          <p className="leading-relaxed text-[#A6A6A6]">
            • <strong>InfinitePay</strong>: É a opção mais lucrativa e recomendada para quem deseja <strong>PIX GRÁTIS (0% taxa)</strong> e a menor taxa no cartão de crédito à vista e parcelado, sem complicação técnica (ativação só com sua InfiniteTag).
            <br />
            • <strong>Mercado Pago</strong>: É excelente para quem prioriza receber no cartão e retirar o dinheiro <strong>na hora (D+0)</strong> e quer a marca com maior reconhecimento entre os pacientes.
            <br />
            • <strong>Presencial</strong>: Mantenha sempre ativo como opção padrão para pacientes que preferem pagar na recepção em dinheiro ou maquininha própria.
          </p>
        </div>

        <div className="flex justify-end">
          <Button onClick={onClose} className="rounded-xl text-xs font-bold">
            Entendido
          </Button>
        </div>
      </div>
    </div>
  );
}
