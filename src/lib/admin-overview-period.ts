export const OVERVIEW_PERIODS = {
  today: "Hoje",
  "7d": "7 dias",
  "30d": "30 dias",
  "6m": "6 meses",
} as const;

export type OverviewPeriod = keyof typeof OVERVIEW_PERIODS;

export const OVERVIEW_PERIOD_OPTIONS = ["today", "7d", "30d", "6m"] as const;

export function selectOverviewPoints<T>(period: OverviewPeriod, daily: T[], monthly: T[]): T[] {
  if (period === "6m") return monthly;
  if (period === "30d") return daily;
  return daily.slice(period === "7d" ? -7 : -1);
}
