import type { ReactNode } from "react";
import {
  GitCompareArrows,
  HardDrive,
  Layers,
  Quote,
  ScanText,
  TimerReset,
  type LucideIcon,
} from "lucide-react";
import { SectionHeading } from "@/components/landing/section-heading";
import { cn } from "@/lib/utils";

const telemetry = [
  { label: "Words", value: "412" },
  { label: "Bullets", value: "14" },
  { label: "Quantified", value: "57%" },
  { label: "Weak verbs", value: "3" },
];

const history = [
  { role: "Senior SWE", score: "82", when: "2m" },
  { role: "Data Analyst", score: "76", when: "1h" },
  { role: "Product Manager", score: "71", when: "3h" },
];

const skimSignals = [
  "Led billing migration to TypeScript",
  "38% latency reduction · 2.4M users",
  "Mentored 6 engineers",
];

const skimFriction = [
  "Weak opener: “Responsible for”",
  "Dense education block",
  "No GitHub link in header",
];

const matrix = [
  {
    label: "Matched",
    count: 18,
    tone: "bg-success",
    terms: ["TypeScript", "React", "Node.js", "CI/CD", "AWS"],
  },
  {
    label: "Missing critical",
    count: 6,
    tone: "bg-danger",
    terms: ["Kubernetes", "GraphQL"],
  },
  {
    label: "Nice-to-have",
    count: 4,
    tone: "bg-warning",
    terms: ["Terraform", "Go"],
  },
];

type CardProps = {
  index: string;
  eyebrow: string;
  icon: LucideIcon;
  title: string;
  className?: string;
  children: ReactNode;
};

function Card({
  index,
  eyebrow,
  icon: Icon,
  title,
  className,
  children,
}: CardProps) {
  return (
    <article
      className={cn(
        "flex flex-col border border-hairline bg-surface p-6 md:p-7",
        className,
      )}
    >
      <div className="flex items-center justify-between">
        <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
          {index} / {eyebrow}
        </span>
        <Icon className="h-4 w-4 text-ink/50" strokeWidth={1.5} aria-hidden />
      </div>
      <h3 className="mt-6 font-display text-2xl leading-tight text-ink">
        {title}
      </h3>
      <div className="mt-4 flex flex-1 flex-col text-sm leading-relaxed text-muted">
        {children}
      </div>
    </article>
  );
}

function MonoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-2 font-mono text-[10px] uppercase tracking-[0.12em]">
      <span className="text-muted">{label}</span>
      <span className="tabular-nums text-ink">{value}</span>
    </div>
  );
}

export function BentoGrid() {
  return (
    <section className="border-b border-hairline py-20 md:py-28">
      <div className="mx-auto max-w-[1240px] px-5 md:px-8">
        <SectionHeading
          index="02"
          eyebrow="Capabilities"
          title="An instrument, not a vibe check."
          description="Two layers of analysis, one contract. Objective telemetry is computed before Gemini sees the file; the model adds judgment, never arithmetic."
        />

        <div className="mt-12 grid gap-3 md:grid-cols-12">
          <Card
            index="02.1"
            eyebrow="Layer one"
            icon={ScanText}
            title="Deterministic telemetry"
            className="md:col-span-7"
          >
            <dl className="divide-y divide-hairline border-y border-hairline">
              {telemetry.map((item) => (
                <MonoRow key={item.label} {...item} />
              ))}
            </dl>
            <p className="mt-4">
              Word count, bullet count, contact checks, section checks,
              quantification rate, weak verbs, repeated openers, and JD overlap.
              Computed in code, authoritative.
            </p>
          </Card>

          <Card
            index="02.2"
            eyebrow="Layer two"
            icon={Layers}
            title="Multimodal read"
            className="md:col-span-5"
          >
            <div className="border border-hairline bg-canvas/60 p-3">
              <div className="flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.16em] text-muted">
                <span>Page 01</span>
                <span>PDF + text</span>
              </div>
              <div className="mt-4 space-y-1.5">
                <div className="h-2 w-1/2 bg-ink/80" />
                <div className="h-1 w-3/4 bg-ink/20" />
                <div className="h-1 w-full bg-ink/15" />
                <div className="h-1 w-5/6 bg-ink/15" />
                <div className="mt-3 h-1.5 w-24 bg-ink/60" />
                <div className="h-1 w-full bg-ink/15" />
                <div className="h-1 w-4/5 bg-ink/15" />
              </div>
              <div className="mt-4 flex flex-wrap gap-1.5 font-mono text-[8px] uppercase tracking-[0.12em] text-muted">
                <span className="border border-hairline px-1.5 py-0.5">
                  Hierarchy
                </span>
                <span className="border border-hairline px-1.5 py-0.5">
                  Density
                </span>
                <span className="border border-hairline px-1.5 py-0.5">
                  Type
                </span>
              </div>
            </div>
            <p className="mt-4">
              PDFs are read visually and textually. DOCX is read as text plus
              structural headings. The layout is evidence, not decoration.
            </p>
          </Card>

          <Card
            index="02.3"
            eyebrow="Verification"
            icon={Quote}
            title="Evidence lock"
            className="md:col-span-5"
          >
            <blockquote className="border-l-2 border-accent pl-4 font-mono text-[11px] leading-relaxed text-ink">
              “cutting p95 latency by 38% for 2.4M users”
            </blockquote>
            <p className="mt-4">
              Every claim must return a verbatim quote. Failed quotes trigger one
              corrective retry, then the request fails cleanly. No paraphrase,
              no invented employers, no invented metrics.
            </p>
            <div className="mt-auto flex items-center gap-2 pt-5 font-mono text-[9px] uppercase tracking-[0.16em] text-success-strong">
              <span className="h-1.5 w-1.5 bg-success" aria-hidden />
              Quote verified
            </div>
          </Card>

          <Card
            index="02.4"
            eyebrow="Job description"
            icon={GitCompareArrows}
            title="Gap matrix"
            className="md:col-span-7"
          >
            <div className="grid gap-5 sm:grid-cols-3">
              {matrix.map((group) => (
                <div key={group.label}>
                  <p className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
                    <span
                      className={cn("h-1.5 w-1.5", group.tone)}
                      aria-hidden
                    />
                    {group.label}
                    <span className="tabular-nums text-ink">
                      {group.count}
                    </span>
                  </p>
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {group.terms.map((term) => (
                      <li
                        key={term}
                        className="border border-hairline bg-canvas/60 px-1.5 py-0.5 font-mono text-[9px] text-ink"
                      >
                        {term}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="mt-5">
              Token overlap is deterministic; semantic matches come from the
              model. Without a JD, keyword weight drops and impact weight rises.
            </p>
          </Card>

          <Card
            index="02.5"
            eyebrow="Recruiter pass"
            icon={TimerReset}
            title="Six-second skim"
            className="md:col-span-6"
          >
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-success-strong">
                  Signals
                </p>
                <ul className="mt-2 space-y-1.5 text-[11px] text-ink">
                  {skimSignals.map((signal) => (
                    <li key={signal} className="flex gap-2">
                      <span className="text-success-strong" aria-hidden>
                        +
                      </span>
                      {signal}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-danger-strong">
                  Friction
                </p>
                <ul className="mt-2 space-y-1.5 text-[11px] text-ink">
                  {skimFriction.map((friction) => (
                    <li key={friction} className="flex gap-2">
                      <span className="text-danger-strong" aria-hidden>
                        −
                      </span>
                      {friction}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <p className="mt-5">
              A three-signal, three-friction read of what a recruiter notices in
              the first pass, before the deep dive.
            </p>
          </Card>

          <Card
            index="02.6"
            eyebrow="Privacy"
            icon={HardDrive}
            title="Local by default"
            className="md:col-span-6"
          >
            <ul className="divide-y divide-hairline border-y border-hairline">
              {history.map((item) => (
                <li
                  key={item.role}
                  className="flex items-center justify-between py-2 font-mono text-[10px] uppercase tracking-[0.12em]"
                >
                  <span className="text-ink">{item.role}</span>
                  <span className="flex items-center gap-3">
                    <span className="tabular-nums text-ink">{item.score}</span>
                    <span className="text-muted">{item.when}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-4">
              Your three most recent reports stay attached to your account.
              Compare, revisit, or delete them at any time. No files are kept.
            </p>
          </Card>
        </div>
      </div>
    </section>
  );
}
