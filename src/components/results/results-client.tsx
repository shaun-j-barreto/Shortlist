"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useAnalysis } from "@/context/AnalysisContext";
import { ResultsHeader } from "@/components/results/results-header";
import { ReportView } from "@/components/results/report-view";
import { ScoreTrend } from "@/components/results/score-trend";
import {
  EmptyState,
  ResultsSkeleton,
  StorageErrorState,
} from "@/components/results/states";

// Compare and history are only needed once a report exists, and compare is
// behind a toggle. Splitting them keeps the first report's JS smaller.
const HistoryBar = dynamic(
  () =>
    import("@/components/results/history-bar").then((module) => ({
      default: module.HistoryBar,
    })),
  { ssr: false },
);

const CompareView = dynamic(
  () =>
    import("@/components/results/compare-view").then((module) => ({
      default: module.CompareView,
    })),
  { ssr: false },
);

export function ResultsClient() {
  const {
    mode,
    status,
    entries,
    activeId,
    active,
    storageError,
    selectEntry,
    deleteEntry,
    clearAll,
  } = useAnalysis();
  const [comparing, setComparing] = useState(false);

  useEffect(() => {
    if (entries.length < 2) setComparing(false);
  }, [entries.length]);

  const activeIndex = active
    ? Math.max(
        0,
        entries.findIndex((entry) => entry.id === active.id),
      )
    : 0;

  return (
    <div className="min-h-screen bg-canvas">
      <ResultsHeader />

      {status === "idle" || status === "loading" ? <ResultsSkeleton /> : null}
      {status === "error" ? <StorageErrorState /> : null}
      {status === "ready" && !active ? <EmptyState /> : null}

      {status === "ready" && active ? (
        <main
          id="main-content"
          className="mx-auto max-w-[1240px] px-5 md:px-8"
        >
          <div className="border-b border-hairline py-5">
            <HistoryBar
              mode={mode}
              entries={entries}
              activeId={activeId}
              comparing={comparing}
              onSelect={(id) => {
                selectEntry(id);
                setComparing(false);
                const reduced = window.matchMedia(
                  "(prefers-reduced-motion: reduce)",
                ).matches;
                window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
              }}
              onClear={clearAll}
              onToggleCompare={() => setComparing((value) => !value)}
            />
          </div>

          {!comparing ? (
            <ScoreTrend entries={entries} activeId={activeId} />
          ) : null}

          {comparing ? (
            <div className="py-8 md:py-10">
              <CompareView entries={entries} />
            </div>
          ) : (
            <ReportView
              entry={active}
              index={activeIndex}
              total={entries.length}
              storageError={storageError}
              onRemove={deleteEntry}
            />
          )}

          <p aria-live="polite" className="sr-only">
            {`Showing report: ${active.label}.`}
          </p>
        </main>
      ) : null}
    </div>
  );
}
