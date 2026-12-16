import Link from "next/link";
import { FileText } from "lucide-react";
import type { AnalysisSummary } from "@/lib/db/queries/analyses";
import { formatShortDate } from "@/lib/client/format";

type HistoryNavProps = {
  summaries: AnalysisSummary[];
  activeId?: string | null;
};

function scoreTone(score: number): string {
  if (score >= 80) return "text-success-strong";
  if (score >= 60) return "text-warning-strong";
  return "text-danger-strong";
}

/**
 * Analysis history. Server-rendered: no hooks, no client bundle, and the active
 * row comes from the route's own id rather than parsing the pathname.
 */
export function HistoryNav({ summaries, activeId }: HistoryNavProps) {
  if (summaries.length === 0) {
    return (
      <p className="border border-dashed border-hairline px-3 py-4 text-xs leading-relaxed text-muted">
        No analyses yet. Upload a resume to start the history.
      </p>
    );
  }

  return (
    <ul className="space-y-1">
      {summaries.map((summary) => {
        const active = summary.id === activeId;

        return (
          <li key={summary.id}>
            <Link
              href={`/reports/${summary.id}`}
              aria-current={active ? "page" : undefined}
              className={`flex items-start gap-3 border-l-2 py-2.5 pl-3 pr-2 transition-colors ${
                active
                  ? "border-accent bg-surface"
                  : "border-transparent hover:border-hairline hover:bg-surface/60"
              }`}
            >
              <FileText
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted"
                aria-hidden
              />

              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm leading-tight text-ink">
                  {summary.label}
                </span>
                <span className="mt-1 flex items-baseline gap-2 font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
                  <span>{summary.fileType.toUpperCase()}</span>
                  <span aria-hidden>·</span>
                  <span>{formatShortDate(summary.createdAt)}</span>
                </span>
              </span>

              <span
                className={`font-mono text-sm tabular-nums ${scoreTone(summary.score)}`}
              >
                {summary.score}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
