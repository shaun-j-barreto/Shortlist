"use client";

import { useEffect, useRef, useState } from "react";
import { Printer, Trash2, X } from "lucide-react";
import type { HistoryEntry } from "@/lib/analyzer/types";
import { useAnalysis } from "@/context/AnalysisContext";
import { formatDate } from "@/lib/client/format";
import { ReportActions } from "@/components/results/report-actions";
import { ScorePanel } from "@/components/results/score-panel";
import { TelemetryStrip } from "@/components/results/telemetry-strip";
import { SkimPanel } from "@/components/results/skim-panel";
import { StrengthsPanel, GapsPanel } from "@/components/results/evidence-panels";
import { RewritesPanel } from "@/components/results/rewrites-panel";
import { AtsPanel } from "@/components/results/ats-panel";
import { KeywordPanel } from "@/components/results/keyword-panel";
import { InterviewPanel } from "@/components/results/interview-panel";
import { EvidenceMap } from "@/components/results/evidence-map";
import { SkillsPanel } from "@/components/results/skills-panel";

type ReportViewProps = {
  entry: HistoryEntry;
  index: number;
  total: number;
  storageError: boolean;
  onRemove: (id: string) => void;
};

export function ReportView({
  entry,
  index,
  total,
  storageError,
  onRemove,
}: ReportViewProps) {
  const [confirmRemove, setConfirmRemove] = useState(false);
  const timerRef = useRef<number | null>(null);
  const { meta } = entry.data;
  const { mode } = useAnalysis();
  const isServer = mode === "server";

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    setConfirmRemove(false);
  }, [entry.id]);

  function requestRemove() {
    if (!confirmRemove) {
      setConfirmRemove(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setConfirmRemove(false), 5000);
      return;
    }

    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setConfirmRemove(false);
    onRemove(entry.id);
  }

  return (
    <div className="py-8 md:py-10">
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div className="min-w-0">
          <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
            Report {String(index + 1).padStart(2, "0")} / {String(total).padStart(2, "0")} ·{" "}
            {formatDate(meta.analyzedAt)}
          </p>
          <h1 className="mt-2 max-w-2xl font-display text-4xl leading-[0.95] tracking-tight text-ink md:text-6xl">
            {meta.role || "Untitled analysis"}
          </h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
            <span>{meta.experience}</span>
            <span aria-hidden>·</span>
            <span>{meta.domain}</span>
            {meta.targetCompany ? (
              <>
                <span aria-hidden>·</span>
                <span>{meta.targetCompany}</span>
              </>
            ) : null}
            <span aria-hidden>·</span>
            <span>{meta.fileType.toUpperCase()}</span>
            <span aria-hidden>·</span>
            <span>{entry.data.deterministic.pageCountEstimate} pages</span>
            {meta.hasJobDescription ? (
              <>
                <span aria-hidden>·</span>
                <span className="text-ink">JD attached</span>
              </>
            ) : (
              <>
                <span aria-hidden>·</span>
                <span>No JD</span>
              </>
            )}
            {meta.cached ? (
              <span className="border border-hairline px-1.5 py-0.5 text-[8px]">
                cache hit
              </span>
            ) : null}
            {entry.isSample ? (
              <span className="border border-accent/50 px-1.5 py-0.5 text-[8px] text-accent-strong">
                sample
              </span>
            ) : null}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 print:hidden">
          {isServer && !entry.isSample ? (
            <ReportActions reportId={entry.id} />
          ) : null}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-2 border border-hairline bg-surface px-3 font-mono text-[9px] uppercase tracking-[0.12em] text-ink transition-colors hover:border-ink"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden />
            Print
          </button>
          <button
            type="button"
            onClick={requestRemove}
            className={
              confirmRemove
                ? "inline-flex h-9 items-center gap-2 border border-danger/50 bg-danger/5 px-3 font-mono text-[9px] uppercase tracking-[0.12em] text-danger-strong"
                : "inline-flex h-9 items-center gap-2 border border-hairline bg-surface px-3 font-mono text-[9px] uppercase tracking-[0.12em] text-muted transition-colors hover:border-ink hover:text-ink"
            }
          >
            {confirmRemove ? (
              <X className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
            )}
            {confirmRemove ? "Confirm remove" : "Remove"}
          </button>
          <span aria-live="polite" className="sr-only">
            {confirmRemove
              ? "Remove this report? Activate the confirm button to delete it."
              : ""}
          </span>
        </div>
      </div>

      {storageError ? (
        <p className="mt-5 border border-warning/40 bg-warning/5 px-4 py-3 text-xs leading-relaxed text-ink">
          {isServer
            ? "Shortlist could not reach the server, so this report may be out of date. Refresh to try again."
            : "Browser storage is blocked, so this report stays in memory only. It will disappear when you close or reload the page."}
        </p>
      ) : null}

      {entry.isSample ? (
        <p className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 border border-accent/40 bg-accent/5 px-4 py-3 text-xs leading-relaxed text-ink">
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-accent-strong">
            Specimen
          </span>
          Illustrative data from a fictional resume. Scores are not from your
          document.
        </p>
      ) : null}

      <div className="mt-6 space-y-3">
        <ScorePanel data={entry.data} />
        <TelemetryStrip data={entry.data} />
        <SkimPanel data={entry.data} />
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-12 lg:gap-10">
        <div className="lg:col-span-7">
          <StrengthsPanel data={entry.data} />
        </div>
        <div className="lg:col-span-5 lg:border-l lg:border-hairline lg:pl-10">
          <GapsPanel data={entry.data} />
        </div>
      </div>

      <div className="mt-10">
        <RewritesPanel data={entry.data} />
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <AtsPanel data={entry.data} />
        <KeywordPanel data={entry.data} />
      </div>

      <div className="mt-3">
        <SkillsPanel data={entry.data} />
      </div>

      <div className="mt-3">
        <EvidenceMap data={entry.data} />
      </div>

      <div className="mt-3">
        <InterviewPanel data={entry.data} />
      </div>

      <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
        <span>
          {isServer ? "Stored in your account" : "Stored in this browser only"}
        </span>
        <span>Deterministic telemetry + Gemini read</span>
        <span>No file retention</span>
      </footer>
    </div>
  );
}
