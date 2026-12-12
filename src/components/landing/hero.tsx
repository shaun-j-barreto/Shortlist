import { AnalyzeResumeButton } from "@/components/ui/resumeModal/analyze-resume-button";
import { KeyboardShortcuts } from "@/components/landing/keyboard-shortcuts";
import { ResumeXray } from "@/components/landing/resume-xray";
import { SampleAuditButton } from "@/components/landing/sample-audit-button";

const meta = ["PDF / DOCX", "Up to 5 MB", "~30 seconds", "No file retention"];

export function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-hairline">
      <div
        aria-hidden
        className="measure-grid pointer-events-none absolute inset-0 opacity-60"
      />

      <div className="relative mx-auto max-w-[1240px] px-5 md:px-8">
        <div className="flex items-center justify-between gap-4 border-b border-hairline py-3 font-mono text-[9px] uppercase tracking-[0.18em] text-muted sm:text-[10px]">
          <span className="flex items-center gap-2 text-ink">
            <span className="h-1.5 w-1.5 bg-accent" aria-hidden />
            Resume diagnostic / 2026
          </span>
          <span className="hidden sm:inline">
            Deterministic + multimodal
          </span>
          <span>Sign in with Google</span>
        </div>

        <div className="grid gap-14 py-16 md:py-20 lg:grid-cols-12 lg:gap-10 lg:py-24">
          <div className="flex flex-col justify-center lg:col-span-7">
            <p className="flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
              <span className="h-px w-8 bg-accent" aria-hidden />
              ATS audit & document read
            </p>

            <h1 className="mt-7 font-display text-[clamp(3.6rem,9vw,7.4rem)] leading-[0.9] tracking-[-0.015em] text-ink">
              Make the
              <br />
              <em className="italic">shortlist</em>
              <span className="text-accent">.</span>
            </h1>

            <p className="mt-7 max-w-xl text-base leading-relaxed text-muted md:text-lg">
              A deterministic ATS audit, then a multimodal read of the document
              itself. Every strength, gap, and rewrite is tied to a verbatim
              line from your resume. No invented metrics.
            </p>

            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
              <AnalyzeResumeButton />
              <SampleAuditButton />
            </div>

            <ul className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-3 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
              {meta.map((item, index) => (
                <li
                  key={item}
                  className="flex items-center gap-5 whitespace-nowrap"
                >
                  {index > 0 ? (
                    <span
                      aria-hidden
                      className="hidden h-3 w-px bg-hairline sm:block"
                    />
                  ) : null}
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <p className="mt-4 flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
              <span aria-hidden className="h-px w-6 bg-hairline" />
              <KeyboardShortcuts />
            </p>
          </div>

          <div className="lg:col-span-5">
            <ResumeXray />
          </div>
        </div>
      </div>
    </section>
  );
}
