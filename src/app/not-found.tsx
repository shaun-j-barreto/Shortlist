import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PrimaryCta } from "@/components/dashboard/primary-cta";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-hairline">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center px-5 md:px-8">
          <Link
            href="/"
            className="flex items-center gap-3"
            aria-label="Shortlist home"
          >
            <span className="h-2.5 w-2.5 bg-accent" aria-hidden />
            <span className="font-display text-2xl leading-none tracking-tight">
              Shortlist
            </span>
            <span className="border-l border-hairline pl-3 font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
              404
            </span>
          </Link>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto flex max-w-[1240px] flex-col px-5 py-20 md:px-8 md:py-28"
      >
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
          Page not found
        </p>
        <h1 className="mt-4 max-w-3xl font-display text-6xl leading-[0.9] tracking-tight text-ink md:text-8xl">
          This page never made the shortlist.
        </h1>
        <p className="mt-6 max-w-md text-sm leading-relaxed text-muted md:text-base">
          The URL does not resolve to a page. Reports saved to your account are
          untouched, so nothing was lost.
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/"
            className="inline-flex h-12 items-center justify-center gap-3 bg-ink px-6 text-sm font-semibold text-white transition-colors hover:bg-accent-strong"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back to the landing page
          </Link>
          <PrimaryCta
            variant="outline"
            signedInLabel="Open dashboard"
            signedOutLabel="Sign in to analyze"
          />
        </div>

        <p className="mt-10 border-t border-hairline pt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
          404 · Nothing is sent to a server when this page loads.
        </p>
      </main>
    </div>
  );
}
