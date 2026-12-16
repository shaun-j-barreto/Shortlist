"use client";

import Link from "next/link";
import { ArrowLeft, RotateCcw } from "lucide-react";

/**
 * Shown when the workspace cannot read from the database. Deliberately distinct
 * from "signed out": nothing is lost, the request just failed.
 */
export function WorkspaceUnavailable({ reset }: { reset: () => void }) {
  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-screen max-w-[760px] flex-col justify-center px-5 py-20 md:px-8"
    >
      <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-warning-strong">
        Temporarily unavailable
      </p>

      <h1 className="mt-4 font-display text-5xl leading-[0.95] tracking-tight text-ink md:text-7xl">
        We could not
        <br />
        <em>reach your workspace.</em>
      </h1>

      <p className="mt-6 max-w-md text-sm leading-relaxed text-muted md:text-base">
        The database did not answer this request. Nothing was deleted and no
        analysis was charged. Retry in a moment — most of these clear on the
        second attempt.
      </p>

      <div className="mt-8 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={reset}
          className="inline-flex h-12 items-center gap-2 bg-accent-strong px-5 text-sm font-semibold text-white transition-colors hover:bg-ink"
        >
          <RotateCcw className="h-4 w-4" aria-hidden />
          Retry
        </button>
        <Link
          href="/dashboard"
          className="inline-flex h-12 items-center gap-2 border border-hairline bg-surface px-5 text-sm font-semibold text-ink transition-colors hover:border-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Back to dashboard
        </Link>
      </div>

      <p className="mt-10 border-t border-hairline pt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
        If this keeps happening, sign out and back in.
      </p>
    </main>
  );
}
