import type { QuotaSnapshot } from "@/lib/quota";

function resetLabel(resetAt: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(new Date(resetAt));
}

/**
 * Monthly allowance readout. `used` includes in-flight reservations, so the
 * meter cannot advertise a unit another tab has already claimed.
 */
export function QuotaMeter({ quota }: { quota: QuotaSnapshot }) {
  const percent = Math.min(
    100,
    Math.round((quota.used / quota.limit) * 100),
  );
  const exhausted = quota.remaining === 0;

  return (
    <div className="border border-hairline bg-surface p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted">
          Analyses left
        </span>
        <span
          className={`font-mono text-sm tabular-nums ${
            exhausted ? "text-danger-strong" : "text-ink"
          }`}
        >
          {quota.remaining}/{quota.limit}
        </span>
      </div>

      <div
        className="mt-2 h-1 w-full bg-hairline"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={quota.limit}
        aria-valuenow={quota.used}
        aria-label={`${quota.used} of ${quota.limit} analyses used this month`}
      >
        <div
          className={exhausted ? "h-full bg-danger" : "h-full bg-accent"}
          style={{ width: `${percent}%` }}
        />
      </div>

      <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
        Resets {resetLabel(quota.resetAt)}
      </p>
    </div>
  );
}
