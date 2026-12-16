import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { getAnalysisByShareToken } from "@/lib/db/queries/analyses";
import { redactAnalysis } from "@/lib/redact";
import { scoreBand } from "@/lib/client/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shared report · Shortlist",
  description: "A redacted, read-only resume diagnostic report.",
  robots: { index: false, follow: false },
};

type SharePageProps = { params: Promise<{ token: string }> };

const RUBRIC_ROWS = [
  { key: "impactQuantification", label: "Impact quantification" },
  { key: "keywordAlignment", label: "Keyword alignment" },
  { key: "atsHygiene", label: "ATS hygiene" },
  { key: "clarityAndVerbs", label: "Clarity and verbs" },
  { key: "visualScannability", label: "Visual scannability" },
] as const;

export default async function SharedReportPage({ params }: SharePageProps) {
  const { token } = await params;

  // Tokens are 22-character base64url strings; reject anything else before
  // touching the database.
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) notFound();

  let report: Awaited<ReturnType<typeof getAnalysisByShareToken>> = null;

  try {
    report = await getAnalysisByShareToken(token);
  } catch {
    notFound();
  }

  if (!report) notFound();

  const analysis = redactAnalysis(report.data.analysis);
  const band = scoreBand(report.data.score);

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-hairline bg-canvas/95">
        <div className="mx-auto flex h-16 max-w-[980px] items-center justify-between gap-6 px-5 md:px-8">
          <Link href="/" className="flex items-center gap-3" aria-label="Shortlist home">
            <span className="h-2.5 w-2.5 bg-accent" aria-hidden />
            <span className="font-display text-2xl leading-none tracking-tight">
              Shortlist
            </span>
          </Link>
          <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
            Shared · read-only
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-[980px] px-5 py-12 md:px-8 md:py-16">
        <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
          {report.data.meta.role || "Resume"} · {report.data.meta.experience} ·{" "}
          {report.data.meta.domain}
        </p>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-6 border-b border-hairline pb-6">
          <h1 className="max-w-xl font-display text-4xl leading-[0.95] tracking-tight md:text-6xl">
            {analysis.scoreJustification.slice(0, 120)}
          </h1>
          <div className="text-right">
            <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
              Score
            </p>
            <p className="font-mono text-6xl tabular-nums leading-none">
              {report.data.score}
            </p>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
              {band.label}
            </p>
          </div>
        </div>

        <section className="mt-10">
          <h2 className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
            Rubric
          </h2>
          <dl className="mt-4 divide-y divide-hairline border-y border-hairline">
            {RUBRIC_ROWS.map((row) => (
              <div
                key={row.key}
                className="flex items-baseline justify-between gap-6 py-3"
              >
                <dt className="text-sm text-muted">{row.label}</dt>
                <dd className="font-mono text-sm tabular-nums">
                  {analysis.rubricScores[row.key]}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {analysis.missing.length > 0 ? (
          <section className="mt-10">
            <h2 className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
              Priority gaps
            </h2>
            <ul className="mt-4 space-y-4">
              {analysis.missing.map((gap, index) => (
                <li key={`${gap.title}-${index}`} className="border-l-2 border-accent pl-4">
                  <p className="text-sm font-semibold">
                    {gap.title}
                    <span className="ml-2 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                      {gap.impact} · +{gap.estimatedGain}
                    </span>
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-muted">
                    {gap.detail}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {analysis.bulletRewrites.length > 0 ? (
          <section className="mt-10">
            <h2 className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
              Rewrites
            </h2>
            <ol className="mt-4 space-y-5">
              {analysis.bulletRewrites.map((rewrite, index) => (
                <li key={`${rewrite.rationale}-${index}`} className="border border-hairline bg-surface p-4">
                  <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
                    {rewrite.rationale}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-muted line-through decoration-hairline">
                    {rewrite.original}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed">{rewrite.rewritten}</p>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {analysis.atsChecklist.length > 0 ? (
          <section className="mt-10">
            <h2 className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
              ATS checklist
            </h2>
            <ul className="mt-4 divide-y divide-hairline border-y border-hairline">
              {analysis.atsChecklist.map((item, index) => (
                <li
                  key={`${item.item}-${index}`}
                  className="flex flex-wrap items-baseline justify-between gap-3 py-3"
                >
                  <span className="text-sm">{item.item}</span>
                  <span
                    className={`font-mono text-[10px] uppercase tracking-[0.14em] ${
                      item.status === "pass"
                        ? "text-success-strong"
                        : item.status === "warn"
                          ? "text-warning-strong"
                          : "text-danger-strong"
                    }`}
                  >
                    {item.status}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <footer className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-hairline pt-6">
          <p className="max-w-md text-xs leading-relaxed text-muted">
            Identity was removed before this page rendered: no name, email,
            phone, profile URL, or file name is included. The owner can revoke
            this link at any time.
          </p>
          <Link
            href="/"
            className="inline-flex h-10 items-center gap-2 border border-hairline bg-surface px-4 text-sm font-semibold transition-colors hover:border-ink"
          >
            Analyze your own resume
            <ArrowUpRight className="h-4 w-4" aria-hidden />
          </Link>
        </footer>
      </main>
    </div>
  );
}
