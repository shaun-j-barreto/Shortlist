"use client";

import { useEffect, useRef, useState } from "react";
import { GitCompareArrows, Trash2, X } from "lucide-react";
import type { HistoryEntry } from "@/lib/analyzer/types";
import type { AnalysisMode } from "@/context/AnalysisContext";
import { HISTORY_LIMIT } from "@/lib/client/analysis-store";
import { formatShortDate } from "@/lib/client/format";

type HistoryBarProps = {
  mode: AnalysisMode;
  entries: HistoryEntry[];
  activeId: string | null;
  comparing: boolean;
  onSelect: (id: string) => void;
  onClear: () => void;
  onToggleCompare: () => void;
};

export function HistoryBar({
  mode,
  entries,
  activeId,
  comparing,
  onSelect,
  onClear,
  onToggleCompare,
}: HistoryBarProps) {
  const isServer = mode === "server";
  const [confirmClear, setConfirmClear] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    setConfirmClear(false);
  }, [entries.length]);

  function requestClear() {
    if (!confirmClear) {
      setConfirmClear(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setConfirmClear(false), 5000);
      return;
    }

    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setConfirmClear(false);
    onClear();
  }

  return (
    <section aria-label="Report history" className="print:hidden">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
            {isServer ? "Saved reports" : "Saved in this browser"} ·{" "}
            {entries.length}/{HISTORY_LIMIT}
          </p>
          <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
            {entries.map((entry, index) => {
              const isActive = entry.id === activeId && !comparing;

              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onSelect(entry.id)}
                  aria-current={isActive ? "true" : undefined}
                  className={
                    isActive
                      ? "group flex min-w-[168px] max-w-[240px] flex-col items-start gap-1 border border-ink bg-ink px-3 py-2 text-left text-white"
                      : "group flex min-w-[168px] max-w-[240px] flex-col items-start gap-1 border border-hairline bg-surface px-3 py-2 text-left text-ink transition-colors hover:border-ink"
                  }
                >
                  <span
                    className={
                      isActive
                        ? "font-mono text-[8px] uppercase tracking-[0.14em] text-white/60"
                        : "font-mono text-[8px] uppercase tracking-[0.14em] text-muted"
                    }
                  >
                    0{index + 1} · {formatShortDate(entry.savedAt)}
                    {entry.isSample ? " · sample" : ""}
                  </span>
                  <span className="line-clamp-1 w-full text-[12px] font-medium">
                    {entry.label}
                  </span>
                  <span className="font-mono text-sm tabular-nums">
                    {entry.data.score}
                    <span
                      className={
                        isActive
                          ? "ml-0.5 text-[9px] text-white/60"
                          : "ml-0.5 text-[9px] text-muted"
                      }
                    >
                      /100
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleCompare}
            disabled={entries.length < 2}
            className="inline-flex h-9 items-center gap-2 border border-hairline bg-surface px-3 font-mono text-[9px] uppercase tracking-[0.12em] text-ink transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <GitCompareArrows className="h-3.5 w-3.5" aria-hidden />
            {comparing ? "Exit compare" : "Compare"}
          </button>
          <button
            type="button"
            onClick={requestClear}
            className={
              confirmClear
                ? "inline-flex h-9 items-center gap-2 border border-danger/50 bg-danger/5 px-3 font-mono text-[9px] uppercase tracking-[0.12em] text-danger-strong"
                : "inline-flex h-9 items-center gap-2 border border-hairline bg-surface px-3 font-mono text-[9px] uppercase tracking-[0.12em] text-muted transition-colors hover:border-ink hover:text-ink"
            }
          >
            {confirmClear ? (
              <X className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
            )}
            {confirmClear
              ? "Confirm clear"
              : isServer
                ? "Delete all"
                : "Clear history"}
          </button>
        </div>
      </div>

      <p aria-live="polite" className="sr-only">
        {confirmClear
          ? isServer
            ? "Delete all reports? Activate the confirm button to remove every saved report."
            : "Clear history? Activate the confirm button to remove all saved reports."
          : ""}
      </p>
    </section>
  );
}
