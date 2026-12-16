import type { Metadata } from "next";
import Link from "next/link";
import { Activity, Clock, Coins, Gauge, Hash, RotateCcw } from "lucide-react";
import { requireOpsSession } from "@/lib/auth/ops";
import {
  getOpsMetrics,
  TOKEN_PRICE_USD,
  type OpsEvent,
  type OpsMetrics,
} from "@/lib/db/queries/ops";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Operations · Shortlist",
  robots: { index: false, follow: false },
};

const EVENT_LABELS: Record<OpsEvent, string> = {
  analysis_completed: "Completed",
  analysis_failed: "Failed",
  dedupe_hit: "Dedupe hits",
  quota_exceeded: "Quota rejections",
  rate_limited: "Rate limited",
  validation_rejected: "Validation rejected",
};

function formatNumber(value: number | null, suffix = ""): string {
  if (value === null) return "—";
  return `${new Intl.NumberFormat("en-US").format(value)}${suffix}`;
}

function formatMs(value: number | null): string {
  return value === null ? "—" : `${value.toLocaleString("en-US")} ms`;
}

function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`;
}

function formatUsd(value: number | null): string {
  if (value === null) return "—";
  return `$${value.toFixed(4)}`;
}

function Tile({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: string;
  hint: string;
  icon: typeof Gauge;
}) {
  return (
    <div className="border border-hairline bg-surface p-5">
      <div className="flex items-center gap-2 text-muted">
        <Icon className="h-3.5 w-3.5" aria-hidden />
        <span className="font-mono text-[10px] uppercase tracking-[0.16em]">
          {label}
        </span>
      </div>
      <p className="mt-3 font-mono text-3xl tabular-nums tracking-tight">
        {value}
      </p>
      <p className="mt-1 text-xs leading-relaxed text-muted">{hint}</p>
    </div>
  );
}

function MetricsView({ metrics }: { metrics: OpsMetrics }) {
  return (
    <>
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Tile
          label="p50 latency"
          value={formatMs(metrics.p50LatencyMs)}
          hint="Model call only, excluding extraction."
          icon={Clock}
        />
        <Tile
          label="p95 latency"
          value={formatMs(metrics.p95LatencyMs)}
          hint="Slowest 1 in 20 analyses in the window."
          icon={Gauge}
        />
        <Tile
          label="Retry rate"
          value={formatPercent(metrics.retryRate)}
          hint="Share of analyses that needed a corrective second call."
          icon={RotateCcw}
        />
        <Tile
          label="Validation failures"
          value={formatPercent(metrics.validationFailureRate)}
          hint="Rejected inputs and unparseable output, over completed plus rejected attempts."
          icon={Activity}
        />
        <Tile
          label="Avg tokens"
          value={`${formatNumber(metrics.avgInputTokens)} / ${formatNumber(metrics.avgOutputTokens)}`}
          hint="Input / output per analysis."
          icon={Hash}
        />
        <Tile
          label="Est. cost"
          value={formatUsd(metrics.estimatedCostPerAnalysisUsd)}
          hint={`At $${TOKEN_PRICE_USD.inputPerMillion}/M in, $${TOKEN_PRICE_USD.outputPerMillion}/M out.`}
          icon={Coins}
        />
      </section>

      <section className="mt-10 grid gap-8 lg:grid-cols-[1fr_1fr]">
        <div>
          <h2 className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
            Distribution
          </h2>
          <dl className="mt-4 divide-y divide-hairline border-y border-hairline">
            <div className="flex items-baseline justify-between py-3">
              <dt className="text-sm text-muted">Retained reports</dt>
              <dd className="font-mono text-sm tabular-nums">
                {formatNumber(metrics.retainedReports)}
              </dd>
            </div>
            <div className="flex items-baseline justify-between py-3">
              <dt className="text-sm text-muted">Mean score</dt>
              <dd className="font-mono text-sm tabular-nums">
                {formatNumber(metrics.avgScore)}
              </dd>
            </div>
            <div className="flex items-baseline justify-between py-3">
              <dt className="text-sm text-muted">Share below 50</dt>
              <dd className="font-mono text-sm tabular-nums">
                {formatPercent(metrics.lowScoreShare)}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            Score and latency aggregates read the retained rows only: each account
            keeps its newest three reports, so these are a rolling sample rather
            than a lifetime total. Event counters below are not pruned.
          </p>
        </div>

        <div>
          <h2 className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
            Events · last {metrics.windowDays} days
          </h2>
          <dl className="mt-4 divide-y divide-hairline border-y border-hairline">
            {metrics.events.length === 0 ? (
              <div className="py-3 text-sm text-muted">
                No events recorded in this window.
              </div>
            ) : (
              metrics.events.map((item) => (
                <div
                  key={item.event}
                  className="flex items-baseline justify-between py-3"
                >
                  <dt className="text-sm text-muted">
                    {EVENT_LABELS[item.event] ?? item.event}
                  </dt>
                  <dd className="font-mono text-sm tabular-nums">
                    {formatNumber(item.count)}
                  </dd>
                </div>
              ))
            )}
          </dl>
        </div>
      </section>
    </>
  );
}

export default async function OpsPage() {
  const session = await requireOpsSession();

  let metrics: OpsMetrics | null = null;
  let error: string | null = null;

  try {
    metrics = await getOpsMetrics(7);
  } catch {
    error = "Metrics are unavailable. Check the database connection.";
  }

  return (
    <main className="mx-auto min-h-screen max-w-[1240px] px-5 py-14 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-6">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
            Internal · not indexed
          </p>
          <h1 className="mt-2 font-display text-4xl tracking-tight">
            Operations
          </h1>
        </div>
        <div className="text-right">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
            Signed in
          </p>
          <p className="text-sm">{session.user.email}</p>
          <Link
            href="/account"
            className="mt-2 inline-block font-mono text-[10px] uppercase tracking-[0.16em] text-accent underline decoration-1 underline-offset-4"
          >
            Account
          </Link>
        </div>
      </header>

      <div className="mt-10">
        {metrics ? (
          <MetricsView metrics={metrics} />
        ) : (
          <p className="border border-hairline bg-surface p-6 text-sm text-muted">
            {error}
          </p>
        )}
      </div>

      <p className="mt-12 border-t border-hairline pt-6 text-xs leading-relaxed text-muted">
        This dashboard renders aggregates only. It never selects resume text,
        file names, job descriptions, or model output, and every counter is a
        number or an enum.
      </p>
    </main>
  );
}
