import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, FileText } from "lucide-react";
import { AnalyzeResumeButton } from "@/components/ui/resumeModal/analyze-resume-button";
import { DashboardShell } from "@/components/dashboard/shell";
import { requireSession } from "@/lib/auth/session";
import { getAnalysisSummaries } from "@/lib/db/queries/analyses";
import { getQuotaSnapshot } from "@/lib/db/queries/usage";
import { formatShortDate } from "@/lib/client/format";

export const metadata: Metadata = {
  title: "Workspace",
  description: "Analyze resumes and keep every readout in one place.",
  robots: { index: false, follow: false },
};

function scoreTone(score: number): string {
  if (score >= 80) return "text-success-strong";
  if (score >= 60) return "text-warning-strong";
  return "text-danger-strong";
}

export default async function DashboardPage() {
  const session = await requireSession("/dashboard");

  const [summaries, quota] = await Promise.all([
    getAnalysisSummaries(session.user.id),
    getQuotaSnapshot(session.user.id),
  ]);

  const firstName = session.user.name?.trim().split(/\s+/)[0] ?? "there";

  return (
    <DashboardShell summaries={summaries} quota={quota}>
      <section className="border-b border-hairline pb-7">
        <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
          Workspace
        </p>
        <h1 className="mt-2 font-display text-5xl leading-[0.92] tracking-tight text-ink md:text-6xl">
          Welcome back, {firstName}.
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
          Upload a resume to get an evidence-backed readout, the questions an
          interviewer is likely to ask, and a map of what your resume proves.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <AnalyzeResumeButton>New analysis</AnalyzeResumeButton>
          <Link
            href="/results"
            className="inline-flex h-12 items-center gap-2 border border-hairline bg-surface px-5 text-sm font-semibold text-ink transition-colors hover:border-ink"
          >
            Open the specimen
            <ArrowUpRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </section>

      {summaries.length === 0 ? (
        <section className="mt-8 border border-dashed border-hairline bg-surface p-8">
          <FileText className="h-5 w-5 text-muted" aria-hidden />
          <h2 className="mt-4 font-display text-3xl leading-none tracking-tight">
            No readouts yet.
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">
            Your first analysis takes about thirty seconds. PDF and DOCX up to
            5 MB. The file is never stored — only the derived report.
          </p>
          <ol className="mt-5 grid gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-muted sm:grid-cols-3">
            <li className="border-t border-hairline pt-2">01 · Upload</li>
            <li className="border-t border-hairline pt-2">02 · Read the gaps</li>
            <li className="border-t border-hairline pt-2">03 · Prep the interview</li>
          </ol>
        </section>
      ) : (
        <section className="mt-8" aria-labelledby="recent-heading">
          <div className="flex items-baseline justify-between">
            <h2
              id="recent-heading"
              className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted"
            >
              Recent readouts
            </h2>
            <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
              {summaries.length} of 10 kept
            </span>
          </div>

          <ul className="mt-3 divide-y divide-hairline border-y border-hairline">
            {summaries.map((summary) => (
              <li key={summary.id}>
                <Link
                  href={`/reports/${summary.id}`}
                  className="group flex items-center gap-4 py-4 transition-colors hover:bg-surface/70"
                >
                  <FileText className="h-4 w-4 shrink-0 text-muted" aria-hidden />

                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">
                      {summary.label}
                    </span>
                    <span className="mt-1 flex items-baseline gap-2 font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
                      <span>{summary.role}</span>
                      <span aria-hidden>·</span>
                      <span>{formatShortDate(summary.createdAt)}</span>
                      <span aria-hidden>·</span>
                      <span>{summary.fileType.toUpperCase()}</span>
                    </span>
                  </span>

                  <span
                    className={`font-mono text-xl tabular-nums ${scoreTone(summary.score)}`}
                  >
                    {summary.score}
                  </span>

                  <ArrowUpRight
                    className="h-4 w-4 shrink-0 text-muted transition-colors group-hover:text-ink"
                    aria-hidden
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </DashboardShell>
  );
}
