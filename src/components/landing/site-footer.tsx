import { AnalyzeResumeButton } from "@/components/ui/resumeModal/analyze-resume-button";
import { SampleAuditButton } from "@/components/landing/sample-audit-button";

const indexLinks = [
  { href: "#method", label: "Method" },
  { href: "#specimens", label: "Specimens" },
  { href: "#rubric", label: "Rubric" },
  { href: "#faq", label: "FAQ" },
];

const system = [
  "Gemini 3 Flash",
  "Deterministic + multimodal",
  "Next.js 15 · TypeScript",
  "No file retention",
];

export function SiteFooter() {
  return (
    <>
      <section className="border-t border-ink bg-ink text-canvas">
        <div className="mx-auto max-w-[1240px] px-5 py-20 md:px-8 md:py-28">
          <div className="flex items-center justify-between border-b border-white/15 pb-4 font-mono text-[9px] uppercase tracking-[0.18em] text-canvas/70">
            <span>08 / Final check</span>
            <span>PDF / DOCX · 5 MB</span>
          </div>

          <div className="mt-10 grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <h2 className="font-display text-5xl leading-[0.95] tracking-tight md:text-7xl">
                Ready for the readout
                <span className="text-accent">?</span>
              </h2>
              <p className="mt-6 max-w-md text-sm leading-relaxed text-canvas/70 md:text-base">
                Upload once. Get the composite score, the evidence behind it,
                the rewrites, and the order to fix them.
              </p>
            </div>

            <div className="flex flex-col justify-end gap-3 lg:col-span-5">
              <AnalyzeResumeButton className="w-full sm:w-auto" />
              <SampleAuditButton
                variant="inverse"
                label="See a specimen first"
                className="w-full sm:w-auto"
              />
              <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.16em] text-canvas/70">
                Google sign-in · No file retention · Press A
              </p>
            </div>
          </div>
        </div>
      </section>

      <footer className="bg-canvas">
        <div className="mx-auto max-w-[1240px] px-5 py-12 md:px-8 md:py-16">
          <div className="grid gap-10 md:grid-cols-12">
            <div className="md:col-span-5">
              <div className="flex items-center gap-3">
                <span className="h-2.5 w-2.5 bg-accent" aria-hidden />
                <span className="font-display text-3xl leading-none tracking-tight">
                  Shortlist
                </span>
              </div>
              <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">
                A resume diagnostic built to show its work. Evidence first,
                arithmetic second, no invented metrics.
              </p>
            </div>

            <nav aria-label="Footer" className="md:col-span-3">
              <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
                Index
              </p>
              <ul className="mt-4 space-y-2.5">
                {indexLinks.map((link) => (
                  <li key={link.href}>
                    <a
                      href={link.href}
                      className="text-sm text-ink transition-colors hover:text-accent-strong"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            <div className="md:col-span-4">
              <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
                System
              </p>
              <ul className="mt-4 space-y-2.5">
                {system.map((item) => (
                  <li key={item} className="text-sm text-muted">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-col gap-3 border-t border-hairline pt-4 font-mono text-[9px] uppercase tracking-[0.16em] text-muted sm:flex-row sm:items-center sm:justify-between">
            <span>© 2026 Shortlist</span>
            <span>Specimen data is illustrative</span>
            <span>Built with Gemini</span>
          </div>
        </div>
      </footer>
    </>
  );
}
