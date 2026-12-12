import Link from "next/link";
import { AccountMenu } from "@/components/account/account-menu";
import { AnalyzeResumeButton } from "@/components/ui/resumeModal/analyze-resume-button";

const navigation = [
  { href: "#method", label: "Method" },
  { href: "#specimens", label: "Specimens" },
  { href: "#rubric", label: "Rubric" },
  { href: "#faq", label: "FAQ" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-hairline bg-canvas/90 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-6 px-5 md:px-8">
        <Link
          href="/"
          className="flex items-center gap-3"
          aria-label="Shortlist home"
        >
          <span className="h-2.5 w-2.5 bg-accent" aria-hidden />
          <span className="font-display text-2xl leading-none tracking-tight">
            Shortlist
          </span>
          <span className="hidden border-l border-hairline pl-3 font-mono text-[9px] uppercase tracking-[0.18em] text-muted sm:inline">
            Resume diagnostic
          </span>
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-8 md:flex">
          {navigation.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted transition-colors hover:text-ink"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-4">
          <span className="hidden font-mono text-[9px] uppercase tracking-[0.16em] text-muted lg:inline">
            PDF / DOCX · 5 MB
          </span>
          <AccountMenu />
          <AnalyzeResumeButton variant="compact" />
        </div>
      </div>
    </header>
  );
}
