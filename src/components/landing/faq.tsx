"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

const faqs = [
  {
    question: "Does Shortlist guarantee an interview?",
    answer:
      "No tool can guarantee a callback. Shortlist removes avoidable parsing failures and shows whether the evidence a recruiter needs is actually present. It cannot create experience you do not have, and it does not promise outcomes.",
  },
  {
    question: "What happens to my resume?",
    answer:
      "The file is processed in memory and is never persisted. An identical request may reuse a short-lived in-memory report cache for up to 30 minutes on the same server instance. Operational logs contain metadata only — never file names, resume text, job descriptions, or model output. Only the derived report is saved, and only to your account when you are signed in.",
  },
  {
    question: "How is the score calculated?",
    answer:
      "Five dimensions are weighted and summed server-side. With a job description, keyword alignment carries 30% and impact 25%. Without one, impact rises to 35% and keyword alignment drops to 20%. ATS hygiene is capped by objective checks such as a missing email address or experience section. The model proposes dimension scores; it never supplies the final total.",
  },
  {
    question: "Which files are supported?",
    answer:
      "Text-based PDF and DOCX files up to 5 MB and 40 pages. Scanned or image-only PDFs are rejected because the analyzer cannot verify verbatim quotes from them. PDFs are read visually and textually; DOCX is read as text plus structural headings.",
  },
  {
    question: "Does it rewrite my entire resume?",
    answer:
      "No. It returns three to six targeted bullet rewrites in XYZ or STAR form, preserving the original facts. When a metric is missing, the rewrite uses a bracketed placeholder such as [X%] or [N users]. It will not invent a number to make the bullet sound stronger.",
  },
  {
    question: "Can I use it without a job description?",
    answer:
      "Yes. The keyword dimension is reweighted and the JD gap matrix is omitted. The audit still covers ATS hygiene, quantification, clarity, visual scanability, evidence-quoted strengths, and prioritized gaps.",
  },
  {
    question: "Can I compare analyses or delete them?",
    answer:
      "Signing in with Google keeps your three most recent reports attached to your account so you can compare versions on any device. Ten analyses are included per calendar month. Deleting a report removes it immediately; deleting your account removes everything.",
  },
];

export function Faq() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq" className="border-b border-hairline py-20 md:py-28">
      <div className="mx-auto max-w-[1240px] px-5 md:px-8">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-4 lg:sticky lg:top-24 lg:self-start">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
              07 / FAQ
            </p>
            <h2 className="mt-3 font-display text-4xl leading-[0.95] tracking-tight text-ink md:text-6xl">
              Questions, answered.
            </h2>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-muted">
              No claims about beating a specific ATS. No retention theater. The
              method section explains exactly what runs.
            </p>
          </div>

          <div className="border-t border-hairline lg:col-span-8">
            {faqs.map((faq, index) => {
              const isOpen = openIndex === index;

              return (
                <div key={faq.question} className="border-b border-hairline">
                  <h3>
                    <button
                      type="button"
                      id={`faq-button-${index}`}
                      aria-expanded={isOpen}
                      aria-controls={`faq-panel-${index}`}
                      onClick={() => setOpenIndex(isOpen ? null : index)}
                      className="flex w-full items-start justify-between gap-6 py-6 text-left"
                    >
                      <span className="font-display text-xl leading-snug text-ink md:text-2xl">
                        {faq.question}
                      </span>
                      <span
                        className={cn(
                          "mt-1 flex h-6 w-6 shrink-0 items-center justify-center border",
                          isOpen
                            ? "border-ink bg-ink text-white"
                            : "border-hairline text-muted",
                        )}
                      >
                        {isOpen ? (
                          <Minus className="h-3.5 w-3.5" aria-hidden />
                        ) : (
                          <Plus className="h-3.5 w-3.5" aria-hidden />
                        )}
                      </span>
                    </button>
                  </h3>
                  <div
                    id={`faq-panel-${index}`}
                    role="region"
                    aria-labelledby={`faq-button-${index}`}
                    aria-hidden={!isOpen}
                    className={cn(
                      "grid transition-[grid-template-rows] duration-300 ease-out",
                      isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
                    )}
                  >
                    <div className="overflow-hidden">
                      <p className="max-w-2xl pb-6 pr-10 text-sm leading-relaxed text-muted">
                        {faq.answer}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
