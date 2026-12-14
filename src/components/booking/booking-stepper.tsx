"use client";

import { Check } from "pulsoicon-react";

export interface BookingStepperProps {
  currentStep: 1 | 2 | 3 | 4;
  onStepClick?: (step: 1 | 2 | 3 | 4) => void;
}

const STEPS = [
  { num: 1, label: "Serviço" },
  { num: 2, label: "Data e Horário" },
  { num: 3, label: "Identificação" },
  { num: 4, label: "Pagamento" },
] as const;

export function BookingStepper({ currentStep, onStepClick }: BookingStepperProps) {
  return (
    <section aria-label="Progresso do agendamento" className="mx-auto mb-6 w-full max-w-xl sm:mb-8">
      <ol className="grid grid-cols-4 rounded-3xl border border-[#EFE6DF] bg-white px-1 py-3.5 shadow-[0_5px_18px_rgba(58,37,24,0.08)] sm:px-3 sm:py-4.5">
        {STEPS.map(({ num, label }) => {
          const isCompleted = currentStep > num;
          const isCurrent = currentStep === num;
          const canNavigate = isCompleted && Boolean(onStepClick);

          return (
            <li key={num} className="relative min-w-0">
              {num < STEPS.length && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-4 left-1/2 h-0.5 w-full -translate-y-1/2 motion-safe:transition-colors sm:top-5 ${
                    isCompleted ? "bg-[var(--button-bg,var(--primary))]" : "bg-[#DBD5D0]"
                  }`}
                />
              )}
              <button
                type="button"
                disabled={!canNavigate}
                onClick={() => onStepClick?.(num)}
                aria-current={isCurrent ? "step" : undefined}
                aria-label={isCompleted ? `${label}, concluída` : undefined}
                className={`group relative z-10 mx-auto flex w-full min-w-0 flex-col items-center gap-1 rounded-lg px-0.5 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] sm:gap-1.5 ${
                  canNavigate ? "cursor-pointer" : "cursor-default"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`grid size-8 shrink-0 place-items-center rounded-full border-2 text-sm font-bold sm:size-10 sm:text-lg ${
                    isCompleted
                      ? "border-transparent bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#fff)] group-enabled:group-hover:brightness-110"
                      : isCurrent
                        ? "border-[var(--primary)] bg-white text-[var(--primary-text,var(--primary))]"
                        : "border-[#DBD5D0] bg-[#FAF8F6] text-[#625B55]"
                  }`}
                >
                  {isCompleted ? <Check className="size-4 sm:size-5" /> : num}
                </span>
                <span
                  className={`mt-0.5 text-[10px] leading-tight font-semibold tracking-tight min-[380px]:text-xs sm:text-sm ${
                    isCurrent
                      ? "text-[var(--public-accent-ink)]"
                      : isCompleted
                        ? "text-[var(--primary-text,var(--primary))]"
                        : "text-[#514944]"
                  }`}
                >
                  {label}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
