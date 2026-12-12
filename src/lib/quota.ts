import { MONTHLY_ANALYSIS_QUOTA } from "@/lib/constants";

export { MONTHLY_ANALYSIS_QUOTA };

/** Current quota period key, e.g. `2026-12`. */
export function currentPeriod(now = new Date()): string {
  return now.toISOString().slice(0, 7);
}

/** First instant of the next quota period (UTC). */
export function nextPeriodStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

export function secondsUntilReset(now = new Date()): number {
  return Math.max(
    1,
    Math.ceil((nextPeriodStart(now).getTime() - now.getTime()) / 1000),
  );
}

export type QuotaSnapshot = {
  used: number;
  limit: number;
  remaining: number;
  period: string;
  resetAt: string;
};

export function toQuotaSnapshot(used: number, now = new Date()): QuotaSnapshot {
  const limit = MONTHLY_ANALYSIS_QUOTA;
  const clamped = Math.max(0, used);
  return {
    used: clamped,
    limit,
    remaining: Math.max(0, limit - clamped),
    period: currentPeriod(now),
    resetAt: nextPeriodStart(now).toISOString(),
  };
}
