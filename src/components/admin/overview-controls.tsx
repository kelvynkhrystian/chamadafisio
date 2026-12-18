import { OVERVIEW_PERIODS } from "@/lib/admin-overview-period";
import { cn } from "@/lib/utils";

const periodLabels = { ...OVERVIEW_PERIODS, all: "Tudo" } as const;

export function OverviewPeriodFilter<Period extends keyof typeof periodLabels>({ value, periods, onChange, appearance = "segmented" }: {
  value: Period | null;
  periods: readonly Period[];
  onChange: (period: Period) => void;
  appearance?: "segmented" | "buttons";
}) {
  const separateButtons = appearance === "buttons";
  return (
    <div role="group" aria-label="Período" className={cn(
      "flex w-full max-w-md border border-[#E5E5E5] bg-white p-1 dark:border-[#2C2C2C] dark:bg-[#171717]",
      separateButtons
        ? "gap-1 rounded-xl lg:w-auto"
        : "gap-1 rounded-full"
    )}>
      {periods.map((period) => (
        <button
          key={period}
          type="button"
          aria-pressed={value === period}
          onClick={() => onChange(period)}
          className={cn(
            "flex-1 cursor-pointer whitespace-nowrap text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]",
            separateButtons ? "min-h-8 rounded-lg border px-2 lg:px-4" : "min-h-8 rounded-full px-1",
            value === period
              ? "border-transparent bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#fff)]"
              : cn(
                "text-[var(--primary-text,var(--primary))] hover:bg-[var(--primary)]/10 dark:text-[#C0C0C0]",
                separateButtons && "border-[var(--primary)]/25 bg-white dark:border-[#333333] dark:bg-[#1E1E1E] dark:hover:bg-[#262626]"
              )
          )}
        >
          {periodLabels[period]}
        </button>
      ))}
    </div>
  );
}
