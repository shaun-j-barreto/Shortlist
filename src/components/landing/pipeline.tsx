const steps = [
  {
    id: "01",
    title: "Validate & extract",
    body: "MIME and magic-byte checks run before parsing. PDF text is extracted with unpdf; DOCX text and structural headings come from mammoth. Image-only PDFs are rejected before any model call.",
    tags: ["Magic bytes", "unpdf", "mammoth"],
  },
  {
    id: "02",
    title: "Deterministic telemetry",
    body: "Words, pages, bullets, contacts, sections, quantification rate, weak verbs, repeated openers, and JD token overlap are computed in code. These values are authoritative and passed to the model as fixed context.",
    tags: ["No model", "Authoritative"],
  },
  {
    id: "03",
    title: "Multimodal analysis",
    body: "PDFs are sent as inline data alongside the extracted text, so layout and typography are part of the evidence. DOCX is analyzed as text plus headings. The model returns structured JSON, not prose.",
    tags: ["Inline PDF", "DOCX text", "Gemini 3"],
  },
  {
    id: "04",
    title: "Verify & score",
    body: "The response is parsed against a strict Zod contract. Quotes are checked as verbatim substrings, invented numbers are rejected, and one corrective retry is allowed. The final score is computed server-side.",
    tags: ["Zod", "One retry", "Server arithmetic"],
  },
];

export function Pipeline() {
  return (
    <section id="method" className="border-b border-hairline py-20 md:py-28">
      <div className="mx-auto max-w-[1240px] px-5 md:px-8">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-4 lg:sticky lg:top-24 lg:self-start">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
              06 / Method
            </p>
            <h2 className="mt-3 font-display text-4xl leading-[0.95] tracking-tight text-ink md:text-6xl">
              From file to verified readout.
            </h2>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-muted">
              Deterministic first, model second, arithmetic last. The order
              matters because it keeps the model from grading its own homework.
            </p>
            <div className="mt-8 border-l-2 border-accent pl-4">
              <p className="font-mono text-[10px] uppercase leading-relaxed tracking-[0.14em] text-ink">
                The model never supplies the final total.
              </p>
            </div>
          </div>

          <ol className="lg:col-span-8">
            {steps.map((step, index) => (
              <li
                key={step.id}
                className={
                  index === 0
                    ? "pb-8"
                    : "border-t border-hairline py-8 last:pb-0"
                }
              >
                <div className="grid gap-4 sm:grid-cols-[56px_1fr]">
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-accent-strong">
                    {step.id}
                  </span>
                  <div>
                    <h3 className="font-display text-2xl leading-tight text-ink md:text-3xl">
                      {step.title}
                    </h3>
                    <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
                      {step.body}
                    </p>
                    <ul className="mt-4 flex flex-wrap gap-1.5">
                      {step.tags.map((tag) => (
                        <li
                          key={tag}
                          className="border border-hairline bg-surface px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-muted"
                        >
                          {tag}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <p className="mt-12 border-t border-hairline pt-4 font-mono text-[9px] uppercase tracking-[0.16em] text-muted">
          Limits · 5 MB maximum · 40 pages · 10 analyses per month · one
          corrective retry
        </p>
      </div>
    </section>
  );
}
