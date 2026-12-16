"use client";

import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import type { HistoryEntry, RubricScores } from "@/lib/analyzer/types";

type ScoreTrendProps = {
  entries: HistoryEntry[];
  activeId: string | null;
};

const ROWS: { key: keyof RubricScores; label: string }[] = [
  { key: "impactQuantification", label: "Impact" },
  { key: "keywordAlignment", label: "Keywords" },
  { key: "atsHygiene", label: "ATS hygiene" },
  { key: "clarityAndVerbs", label: "Clarity" },
  { key: "visualScannability", label: "Scan" },
];

function Delta({ value }: { value: number }) {
  if (value === 0) {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-muted">
        <ArrowRight className="h-3 w-3" aria-hidden />0
      </span>
    );
  }

  const up = value > 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;

  return (
    <span
      className={`inline-flex items-center gap-1 font-mono text-[11px] tabular-nums ${
        up ? "text-success-strong" : "text-danger-strong"
      }`}
    >
      <Icon className="h-3 w-3" aria-hidden />
      {up ? "+" : ""}
      {value}
    </span>
  );
}

/**
 * Sub-score deltas between the active report and the one saved before it.
 * Renders nothing with fewer than two reports: an empty trend box is noise.
 */
export function ScoreTrend({ entries, activeId }: ScoreTrendProps) {
  if (entries.length < 2) return null;

  const index = Math.max(
    0,
    entries.findIndex((entry) => entry.id === activeId),
  );
  const current = entries[index];
  const previous = entries[index + 1];

  if (!current || !previous) return null;

  const totalDelta = current.data.score - previous.data.score;
  const currentRubric = current.data.analysis.rubricScores;
  const previousRubric = previous.data.analysis.rubricScores;

  return (
    <section
      aria-label="Change since the previous report"
      className="border-y border-hairline bg-surface"
    >
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-x-8 gap-y-3 px-5 py-4 md:px-8">
        <div className="flex items-baseline gap-2">
          <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
            vs previous
          </span>
          <span className="font-mono text-lg tabular-nums">
            <Delta value={totalDelta} />
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          {ROWS.map((row) => (
            <div key={row.key} className="flex items-baseline gap-2">
              <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
                {row.label}
              </span>
              <Delta value={currentRubric[row.key] - previousRubric[row.key]} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
