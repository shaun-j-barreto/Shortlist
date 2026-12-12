"use client";

import Link from "next/link";
import { ArrowLeft, RotateCcw } from "lucide-react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-screen max-w-[760px] flex-col justify-center px-5 py-20 md:px-8"
    >
      <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-danger-strong">
        Runtime error
      </p>
      <h1 className="mt-4 font-display text-5xl leading-[0.95] tracking-tight text-ink md:text-7xl">
        The readout
        <br />
        <em>stopped mid-page.</em>
      </h1>
      <p className="mt-6 max-w-md text-sm leading-relaxed text-muted md:text-base">
        This page failed to render. Your saved reports are stored in your
        account and are not affected. Retry the render, or start again from the
        landing page.
      </p>

      <div className="mt-8 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={reset}
          className="inline-flex h-12 items-center gap-2 bg-accent-strong px-5 text-sm font-semibold text-white transition-colors hover:bg-ink"
        >
          <RotateCcw className="h-4 w-4" aria-hidden />
          Try again
        </button>
        <Link
          href="/"
          className="inline-flex h-12 items-center gap-2 border border-hairline bg-surface px-5 text-sm font-semibold text-ink transition-colors hover:border-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Back to Shortlist
        </Link>
      </div>

      {error.digest ? (
        <p className="mt-8 border-t border-hairline pt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
          Error digest · {error.digest}
        </p>
      ) : null}
    </main>
  );
}
