"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import type { AnalysisSummary } from "@/lib/db/queries/analyses";
import type { QuotaSnapshot } from "@/lib/quota";
import { HistoryNav } from "@/components/dashboard/history-nav";
import { QuotaMeter } from "@/components/dashboard/quota-meter";
import { UserMenu } from "@/components/dashboard/user-menu";
import { AnalyzeResumeButton } from "@/components/ui/resumeModal/analyze-resume-button";

type DashboardShellProps = {
  summaries: AnalysisSummary[];
  quota: QuotaSnapshot;
  activeId?: string | null;
  children: ReactNode;
};

function SidebarContent({
  summaries,
  quota,
  activeId,
}: Omit<DashboardShellProps, "children">) {
  return (
    <div className="flex flex-col gap-5">
      <QuotaMeter quota={quota} />

      <div>
        <p className="mb-2 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
          <span>Analyses</span>
          <span>{summaries.length}</span>
        </p>
        <HistoryNav summaries={summaries} activeId={activeId} />
      </div>
    </div>
  );
}

export function DashboardShell({
  summaries,
  quota,
  activeId,
  children,
}: DashboardShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setDrawerOpen(false);
    }

    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [drawerOpen]);

  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-50 border-b border-hairline bg-canvas/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-5 md:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open analysis history"
              aria-expanded={drawerOpen}
              className="inline-flex h-9 w-9 items-center justify-center border border-hairline bg-surface text-muted transition-colors hover:border-ink hover:text-ink lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden />
            </button>

            <Link
              href="/dashboard"
              className="flex items-center gap-3"
              aria-label="Shortlist dashboard"
            >
              <span className="h-2.5 w-2.5 bg-accent" aria-hidden />
              <span className="font-display text-2xl leading-none tracking-tight">
                Shortlist
              </span>
              <span className="hidden border-l border-hairline pl-3 font-mono text-[9px] uppercase tracking-[0.18em] text-muted sm:inline">
                Workspace
              </span>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <AnalyzeResumeButton variant="compact" />
            <UserMenu />
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1440px]">
        <aside className="hidden w-[272px] shrink-0 border-r border-hairline lg:block">
          <div className="sticky top-16 max-h-[calc(100vh-4rem)] overflow-y-auto p-5">
            <SidebarContent
              summaries={summaries}
              quota={quota}
              activeId={activeId}
            />
          </div>
        </aside>

        <main
          id="main-content"
          className="min-w-0 flex-1 px-5 py-8 md:px-8 md:py-10"
        >
          {children}
        </main>
      </div>

      {drawerOpen ? (
        <div className="fixed inset-0 z-[90] lg:hidden">
          <div
            role="presentation"
            onClick={() => setDrawerOpen(false)}
            className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Analysis history"
            className="absolute left-0 top-0 h-full w-[300px] max-w-[85vw] overflow-y-auto border-r border-hairline bg-canvas p-5"
          >
            <div className="mb-5 flex items-center justify-between">
              <span className="font-display text-xl leading-none">History</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close history"
                className="inline-flex h-8 w-8 items-center justify-center border border-hairline bg-surface text-muted transition-colors hover:border-ink hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
            <SidebarContent
              summaries={summaries}
              quota={quota}
              activeId={activeId}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
