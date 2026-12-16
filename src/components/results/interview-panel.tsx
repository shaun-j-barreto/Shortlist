"use client";

import { useState } from "react";
import { Check, Copy, MessagesSquare } from "lucide-react";
import type {
  MockQuestion,
  MockQuestionCategory,
  StoredAnalysis,
} from "@/lib/analyzer/types";

const CATEGORY_LABELS: Record<MockQuestionCategory, string> = {
  metric: "Metrics",
  mechanism: "Mechanism",
  scope: "Scope",
  depth: "Depth",
  timeline: "Timeline",
  seniority: "Seniority",
  gap: "Gap",
};

const CATEGORY_ORDER: MockQuestionCategory[] = [
  "metric",
  "mechanism",
  "scope",
  "depth",
  "timeline",
  "seniority",
  "gap",
];

type Filter = "all" | MockQuestionCategory;

function categoryClass(category: MockQuestionCategory): string {
  return category === "gap"
    ? "border-accent/40 text-accent-strong"
    : "border-hairline text-muted";
}

function questionText(questions: MockQuestion[]): string {
  return questions
    .map(
      (item, index) =>
        `${index + 1}. [${CATEGORY_LABELS[item.category]}] ${item.question}\n   Source: ${item.anchor}`,
    )
    .join("\n\n");
}

function QuestionCard({ question }: { question: MockQuestion }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(question.question);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard access can be denied; the question is still readable.
    }
  }

  return (
    <li className="break-inside-avoid border-t border-hairline py-4 first:border-t-0 first:pt-0">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <span
            className={`inline-block border px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.14em] ${categoryClass(
              question.category,
            )}`}
          >
            {CATEGORY_LABELS[question.category]}
          </span>

          <p className="mt-2 text-sm leading-relaxed text-ink">
            {question.question}
          </p>

          <p className="mt-2 border-l-2 border-hairline pl-3 font-mono text-[10px] leading-relaxed text-muted">
            {question.anchor}
          </p>

          <p className="mt-2 text-xs leading-relaxed text-muted">
            {question.why}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void copy()}
          aria-label="Copy question"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center border border-hairline bg-canvas text-muted transition-colors hover:border-ink hover:text-ink"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-success-strong" aria-hidden />
          ) : (
            <Copy className="h-3.5 w-3.5" aria-hidden />
          )}
        </button>
      </div>
    </li>
  );
}

/**
 * Clarification questions generated alongside the analysis. Reports saved before
 * this feature have none, so the panel degrades to a single sentence rather than
 * rendering an empty shell.
 */
export function InterviewPanel({ data }: { data: StoredAnalysis }) {
  const questions = data.analysis.mockQuestions ?? [];
  const dropped = data.analysis.questionMeta?.dropped ?? 0;
  const [filter, setFilter] = useState<Filter>("all");
  const [copiedAll, setCopiedAll] = useState(false);

  const counts = CATEGORY_ORDER.map((category) => ({
    category,
    count: questions.filter((item) => item.category === category).length,
  })).filter((entry) => entry.count > 0);

  const visible =
    filter === "all"
      ? questions
      : questions.filter((item) => item.category === filter);

  async function copyAll() {
    try {
      await navigator.clipboard.writeText(questionText(visible));
      setCopiedAll(true);
      window.setTimeout(() => setCopiedAll(false), 1600);
    } catch {
      // Clipboard access can be denied.
    }
  }

  return (
    <section
      aria-labelledby="interview-heading"
      className="border border-hairline bg-surface p-5 md:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2
          id="interview-heading"
          className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-muted"
        >
          <MessagesSquare className="h-3.5 w-3.5" aria-hidden />
          Interview prep
        </h2>

        {questions.length > 0 ? (
          <div className="flex items-center gap-3">
            <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
              {questions.length} questions
            </span>
            <button
              type="button"
              onClick={() => void copyAll()}
              className="inline-flex h-7 items-center gap-1.5 border border-hairline bg-canvas px-2 font-mono text-[8px] uppercase tracking-[0.12em] text-muted transition-colors hover:border-ink hover:text-ink"
            >
              {copiedAll ? (
                <Check className="h-3 w-3 text-success-strong" aria-hidden />
              ) : (
                <Copy className="h-3 w-3" aria-hidden />
              )}
              {copiedAll ? "Copied" : "Copy all"}
            </button>
          </div>
        ) : null}
      </div>

      {questions.length === 0 ? (
        <p className="mt-4 text-sm leading-relaxed text-muted">
          Interview questions were not generated for this report. Run a new
          analysis to get them.
        </p>
      ) : (
        <>
          <p className="mt-2 max-w-2xl text-xs leading-relaxed text-muted">
            The questions a hiring manager is likely to ask, one per ambiguity
            the resume leaves open. Each is tied to the line it comes from. No
            answers — the point is to rehearse.
          </p>

          {dropped > 0 ? (
            <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
              {`${dropped} ${
                dropped === 1 ? "question" : "questions"
              } could not be verified against the document text and ${
                dropped === 1 ? "was" : "were"
              } removed`}
            </p>
          ) : null}

          <div
            role="group"
            aria-label="Filter questions by category"
            className="mt-4 flex flex-wrap gap-1.5"
          >
            <button
              type="button"
              onClick={() => setFilter("all")}
              aria-pressed={filter === "all"}
              className={`border px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] transition-colors ${
                filter === "all"
                  ? "border-ink bg-ink text-white"
                  : "border-hairline bg-canvas text-muted hover:border-ink hover:text-ink"
              }`}
            >
              All {questions.length}
            </button>

            {counts.map((entry) => (
              <button
                key={entry.category}
                type="button"
                onClick={() => setFilter(entry.category)}
                aria-pressed={filter === entry.category}
                className={`border px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] transition-colors ${
                  filter === entry.category
                    ? "border-ink bg-ink text-white"
                    : "border-hairline bg-canvas text-muted hover:border-ink hover:text-ink"
                }`}
              >
                {CATEGORY_LABELS[entry.category]} {entry.count}
              </button>
            ))}
          </div>

          <div className="mt-5 gap-x-10 lg:columns-2">
            {CATEGORY_ORDER.map((category) => {
              const group = visible.filter(
                (question) => question.category === category,
              );
              if (group.length === 0) return null;

              return (
                <div key={category} className="mb-6 break-inside-avoid">
                  <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted">
                    {CATEGORY_LABELS[category]}
                  </p>
                  <ul className="mt-2">
                    {group.map((question, index) => (
                      <QuestionCard
                        key={`${category}-${index}`}
                        question={question}
                      />
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
