"use client";

import React, { useState } from "react";
import {
  ExternalLink,
  Smartphone,
  Laptop,
  Globe,
  Key,
  ShieldCheck,
  CheckCircle2,
  ChevronDown,
  Sparkles,
  Info,
} from "pulsoicon-react";
import type { PaymentProviderKey } from "@/lib/payments/types";
import {
  GATEWAYS_CONNECTION_GUIDES,
  type GatewayGuideData,
  type GuideStep,
} from "@/lib/payments/fees-info";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface GatewayConnectionGuideProps {
  providerKey: PaymentProviderKey;
  className?: string;
  defaultOpen?: boolean;
}

export function GatewayConnectionGuide({
  providerKey,
  className,
  defaultOpen = true,
}: GatewayConnectionGuideProps) {
  const guide = GATEWAYS_CONNECTION_GUIDES[providerKey];
  const [isOpen, setIsOpen] = useState(defaultOpen);

  if (!guide || (providerKey !== "INFINITEPAY" && providerKey !== "MERCADO_PAGO" && providerKey !== "PAGBANK" && providerKey !== "IN_PERSON")) {
    return null;
  }

  return (
    <div
      className={cn(
        "rounded-2xl border border-slate-200 dark:border-[#2C2C2C] bg-white dark:bg-[#161616] overflow-hidden shadow-xs transition-all",
        className
      )}
    >
      {/* Botão de Toggle do Guia */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full flex items-center justify-between p-4 sm:p-5 text-left hover:bg-slate-50 dark:hover:bg-[#1A1A1A] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center shrink-0">
            <Globe className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 flex-wrap">
              <span>{guide.title}</span>
              <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                Links Oficiais & Instruções
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {guide.subtitle}
            </p>
          </div>
        </div>

        <ChevronDown
          className={cn(
            "w-4 h-4 text-slate-400 transition-transform duration-200 shrink-0",
            isOpen && "rotate-180"
          )}
        />
      </button>

      {/* Conteúdo Expansível do Guia */}
      {isOpen && (
        <div className="p-4 sm:p-6 pt-0 border-t border-slate-100 dark:border-[#242424] space-y-5">
          {/* Barra de Ações com Links Diretos */}
          {guide.portalUrl && (
            <div className="pt-4 flex flex-wrap items-center gap-2.5">
              <a
                href={guide.portalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--primary)] text-white hover:opacity-95 font-heading font-bold text-xs shadow-xs transition-transform hover:scale-[1.01] active:scale-[0.99]"
              >
                <Laptop className="w-4 h-4" />
                <span>{guide.portalButtonText}</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-80" />
              </a>

              {guide.secondaryPortalUrl && guide.secondaryPortalText && (
                <a
                  href={guide.secondaryPortalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#333] bg-slate-50 dark:bg-[#1E1E1E] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#252525] font-semibold text-xs transition-colors"
                >
                  <Globe className="w-3.5 h-3.5 text-slate-500" />
                  <span>{guide.secondaryPortalText}</span>
                  <ExternalLink className="w-3 h-3 opacity-60" />
                </a>
              )}

              {/* Botões do App no Celular (se houver) */}
              {(guide.playStoreUrl || guide.appStoreUrl) && (
                <div className="flex items-center gap-1.5 pl-1 sm:ml-auto">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1">
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>App no Celular:</span>
                  </span>

                  {guide.playStoreUrl && (
                    <a
                      href={guide.playStoreUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-semibold text-[var(--primary)] hover:underline px-1.5 py-0.5 rounded bg-[var(--primary)]/5"
                    >
                      Android (Play Store)
                    </a>
                  )}

                  {guide.appStoreUrl && (
                    <a
                      href={guide.appStoreUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-semibold text-[var(--primary)] hover:underline px-1.5 py-0.5 rounded bg-[var(--primary)]/5"
                    >
                      iOS (App Store)
                    </a>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Cards do Passo a Passo */}
          <div className={cn("grid grid-cols-1 gap-3", !guide.portalUrl && "pt-4")}>
            {guide.steps.map((st) => (
              <div
                key={st.number}
                className="flex items-start gap-3.5 p-3.5 rounded-xl border border-slate-100 dark:border-[#262626] bg-slate-50/60 dark:bg-[#1A1A1A]"
              >
                <div className="w-6 h-6 rounded-lg bg-[var(--primary)] text-white font-bold text-xs flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                  {st.number}
                </div>
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {st.title}
                    </h4>
                    {st.badge && (
                      <span className="text-[10px] font-semibold text-[var(--primary)] bg-[var(--primary)]/10 px-2 py-0.5 rounded-md">
                        {st.badge}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {st.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Dica de Especialista & Segurança */}
          <div className="space-y-2 pt-1">
            <div className="p-3.5 rounded-xl bg-emerald-500/5 border border-emerald-500/20 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="font-bold text-emerald-950 dark:text-emerald-100">Dica Prática:</span>
                <p className="leading-relaxed text-[11px] text-emerald-800 dark:text-emerald-300">
                  {guide.tip}
                </p>
              </div>
            </div>

            <div className="px-3 py-2 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{guide.securityNote}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
