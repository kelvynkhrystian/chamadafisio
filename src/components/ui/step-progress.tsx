"use client";

import React from "react";
import { Check } from "pulsoicon-react";
import { cn } from "@/lib/utils";

export interface StepItem {
  id: number;
  label: string;
  shortLabel?: string;
}

export interface StepProgressProps {
  steps: ReadonlyArray<StepItem>;
  currentStep: number;
  onStepClick?: (stepId: number) => void;
  allowForwardClick?: boolean;
  variant?: "default" | "compact";
  surface?: "auto" | "light";
  className?: string;
}

/**
 * Indicador de etapas conectado horizontalmente (Lei da Conectividade Uniforme + Lei de Miller).
 * Mantém a mesma linguagem visual em páginas extensas e modais, no modo claro e escuro.
 */
export function StepProgress({
  steps,
  currentStep,
  onStepClick,
  allowForwardClick = false,
  variant = "default",
  surface = "auto",
  className,
}: StepProgressProps) {
  const isCompact = variant === "compact";
  const isLightOnly = surface === "light";

  return (
    <nav
      aria-label="Progresso das etapas"
      className={cn(
        "w-full select-none",
        isCompact ? "mb-4" : "mb-6",
        className
      )}
    >
      <ol className="flex items-start justify-between w-full">
        {steps.map((step, index) => {
          const isCompleted = currentStep > step.id;
          const isCurrent = currentStep === step.id;
          const isClickable = Boolean(
            onStepClick && (isCompleted || allowForwardClick || isCurrent)
          );

          const nodeClasses = cn(
            "rounded-full flex items-center justify-center font-bold transition-all duration-200 shrink-0 tabular-nums",
            isCompact ? "w-7 h-7 text-[11px]" : "w-8 h-8 text-xs",
            isCompleted
              ? "bg-[var(--primary)] text-white shadow-xs"
              : isCurrent
              ? "bg-[var(--primary)] text-white shadow-sm ring-4 ring-[var(--primary)]/20"
              : isLightOnly
              ? "bg-slate-100 text-slate-500 border border-slate-200"
              : "bg-[#F3F3F3] dark:bg-[#222222] text-[#737373] dark:text-[#8E8E8E] border border-[#E5E5E5] dark:border-[#333333]"
          );

          const labelClasses = cn(
            "leading-tight text-center transition-colors duration-200 max-w-[92px] sm:max-w-[130px]",
            isCompact ? "text-[10px] sm:text-[11px]" : "text-[11px] sm:text-xs",
            isCurrent
              ? "font-semibold text-[var(--primary)]"
              : isCompleted
              ? isLightOnly
                ? "font-medium text-slate-700"
                : "font-medium text-[#262626] dark:text-[#E5E5E5]"
              : isLightOnly
              ? "font-normal text-slate-400"
              : "font-normal text-[#737373] dark:text-[#8E8E8E]"
          );

          return (
            <React.Fragment key={step.id}>
              <li className="flex flex-col items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={!isClickable}
                  onClick={() => isClickable && onStepClick?.(step.id)}
                  aria-current={isCurrent ? "step" : undefined}
                  className={cn(
                    "flex flex-col items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] rounded-lg px-1 py-0.5 transition-opacity",
                    isClickable ? "cursor-pointer hover:opacity-90" : "cursor-default"
                  )}
                >
                  <span className={nodeClasses}>
                    {isCompleted ? (
                      <Check className={cn(isCompact ? "w-3.5 h-3.5" : "w-4 h-4", "stroke-[2.5]")} />
                    ) : (
                      <span>{step.id}</span>
                    )}
                  </span>

                  <span className={labelClasses}>
                    {step.shortLabel ? (
                      <>
                        <span className="hidden sm:inline">{step.label}</span>
                        <span className="inline sm:hidden">{step.shortLabel}</span>
                      </>
                    ) : (
                      step.label
                    )}
                  </span>
                </button>
              </li>

              {index < steps.length - 1 && (
                <li
                  aria-hidden="true"
                  className={cn(
                    "flex-1 mx-1.5 sm:mx-2.5",
                    isCompact ? "mt-3.5" : "mt-4"
                  )}
                >
                  <div
                    className={cn(
                      "h-0.5 w-full rounded-full transition-colors duration-300",
                      currentStep > step.id
                        ? "bg-[var(--primary)]"
                        : isLightOnly
                        ? "bg-slate-200"
                        : "bg-[#E5E5E5] dark:bg-[#2F2F2F]"
                    )}
                  />
                </li>
              )}
            </React.Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
