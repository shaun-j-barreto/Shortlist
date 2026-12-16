import { gt, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { analyses, opsEvents } from "@/lib/db/schema";

/**
 * Event names are a closed set. They are written to a counter table, never to
 * a row that could be joined back to a user, and never contain resume text.
 */
export type OpsEvent =
  | "dedupe_hit"
  | "quota_exceeded"
  | "rate_limited"
  | "validation_rejected"
  | "analysis_failed"
  | "analysis_completed";

export function utcDay(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Best-effort daily increment. Telemetry must never fail a request, so the
 * caller swallows errors — a missing metric is cheaper than a 500.
 */
export async function recordOpsEvent(
  event: OpsEvent,
  day = utcDay(),
): Promise<void> {
  const db = getDb();
  await db
    .insert(opsEvents)
    .values({ event, day, count: 1 })
    .onConflictDoUpdate({
      target: [opsEvents.event, opsEvents.day],
      set: {
        count: sql`${opsEvents.count} + 1`,
        updatedAt: new Date(),
      },
    });
}

export type OpsMetrics = {
  windowDays: number;
  retainedReports: number;
  p50LatencyMs: number | null;
  p95LatencyMs: number | null;
  retryRate: number;
  validationFailureRate: number;
  avgInputTokens: number | null;
  avgOutputTokens: number | null;
  avgScore: number | null;
  lowScoreShare: number;
  estimatedCostPerAnalysisUsd: number | null;
  events: { event: OpsEvent; count: number }[];
};

/**
 * Prices are published list prices for the configured model, expressed per
 * million tokens. They are an estimate, not a bill: the provider may change
 * them, and cached-token discounts are not modelled.
 */
export const TOKEN_PRICE_USD = {
  inputPerMillion: 0.3,
  outputPerMillion: 2.5,
} as const;

function ratio(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.round((numerator / denominator) * 1000) / 10;
}

export async function getOpsMetrics(windowDays = 7): Promise<OpsMetrics> {
  const db = getDb();
  const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);

  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      p50: sql<
        number | null
      >`percentile_cont(0.5) within group (order by ${analyses.latencyMs})::int`,
      p95: sql<
        number | null
      >`percentile_cont(0.95) within group (order by ${analyses.latencyMs})::int`,
      retried: sql<number>`(count(*) filter (where ${analyses.attempts} > 1))::int`,
      withAttempts: sql<number>`(count(*) filter (where ${analyses.attempts} is not null))::int`,
      avgInput: sql<number | null>`avg(${analyses.inputTokens})::int`,
      avgOutput: sql<number | null>`avg(${analyses.outputTokens})::int`,
      avgScore: sql<number | null>`avg(${analyses.score})::int`,
      lowScores: sql<number>`(count(*) filter (where ${analyses.score} < 50))::int`,
    })
    .from(analyses)
    .where(gt(analyses.createdAt, since));

  const eventRows = await db
    .select({
      event: opsEvents.event,
      count: sql<number>`sum(${opsEvents.count})::int`,
    })
    .from(opsEvents)
    .where(sql`${opsEvents.day} >= ${utcDay(since)}`)
    .groupBy(opsEvents.event);

  const total = row?.total ?? 0;
  const eventCount = (event: OpsEvent): number =>
    eventRows.find((item) => item.event === event)?.count ?? 0;

  // A "model attempt" is either a completed analysis or one rejected before it
  // could complete. Dedupe hits and rejected submissions never reach the model,
  // so they are excluded from the denominator.
  const modelAttempts =
    eventCount("analysis_completed") + eventCount("validation_rejected");

  const perAnalysis =
    row?.avgInput == null || row.avgOutput == null
      ? null
      : Math.round(
          ((row.avgInput * TOKEN_PRICE_USD.inputPerMillion +
            row.avgOutput * TOKEN_PRICE_USD.outputPerMillion) /
            1_000_000) *
            10_000,
        ) / 10_000;

  return {
    windowDays,
    retainedReports: total,
    p50LatencyMs: row?.p50 ?? null,
    p95LatencyMs: row?.p95 ?? null,
    retryRate: ratio(row?.retried ?? 0, row?.withAttempts ?? 0),
    validationFailureRate: ratio(
      eventCount("validation_rejected"),
      Math.max(modelAttempts, 1),
    ),
    avgInputTokens: row?.avgInput ?? null,
    avgOutputTokens: row?.avgOutput ?? null,
    avgScore: row?.avgScore ?? null,
    lowScoreShare: ratio(row?.lowScores ?? 0, total),
    estimatedCostPerAnalysisUsd: perAnalysis,
    events: eventRows.map((item) => ({
      event: item.event as OpsEvent,
      count: item.count,
    })),
  };
}
