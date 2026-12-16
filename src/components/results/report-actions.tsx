"use client";

import { useState } from "react";
import { Check, Download, Link2, Loader2 } from "lucide-react";

type ReportActionsProps = { reportId: string };

type State = "idle" | "working" | "done" | "error";

/**
 * Share and export are server-mode only: sample reports in `/results` are local
 * and have no row to share or export.
 */
export function ReportActions({ reportId }: ReportActionsProps) {
  const [shareState, setShareState] = useState<State>("idle");
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function createShareLink() {
    setShareState("working");
    setError(null);

    try {
      const response = await fetch(`/api/reports/${reportId}/share`, {
        method: "POST",
      });
      const body: unknown = await response.json();

      if (!response.ok || typeof body !== "object" || body === null) {
        throw new Error("share failed");
      }

      const path = (body as { path?: unknown }).path;
      if (typeof path !== "string") throw new Error("share failed");

      const absolute = `${window.location.origin}${path}`;
      setShareUrl(absolute);
      setShareState("done");

      try {
        await navigator.clipboard.writeText(absolute);
      } catch {
        // Clipboard access can be denied; the link is still shown below.
      }
    } catch {
      setShareState("error");
      setError("The share link could not be created.");
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2 print:hidden">
        <button
          type="button"
          onClick={createShareLink}
          disabled={shareState === "working"}
          className="inline-flex h-9 items-center gap-2 border border-hairline bg-surface px-3 font-mono text-[9px] uppercase tracking-[0.12em] text-muted transition-colors hover:border-ink hover:text-ink disabled:opacity-60"
        >
          {shareState === "working" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          ) : shareState === "done" ? (
            <Check className="h-3.5 w-3.5 text-success-strong" aria-hidden />
          ) : (
            <Link2 className="h-3.5 w-3.5" aria-hidden />
          )}
          {shareState === "done" ? "Link copied" : "Share"}
        </button>
        <a
          href={`/api/reports/${reportId}/export?format=md`}
          className="inline-flex h-9 items-center gap-2 border border-hairline bg-surface px-3 font-mono text-[9px] uppercase tracking-[0.12em] text-muted transition-colors hover:border-ink hover:text-ink"
        >
          <Download className="h-3.5 w-3.5" aria-hidden />
          Export
        </a>
      </div>

      {shareUrl ? (
        <p className="max-w-[280px] truncate font-mono text-[9px] text-muted">
          {shareUrl}
        </p>
      ) : null}
      {error ? (
        <p className="font-mono text-[9px] text-danger-strong">{error}</p>
      ) : null}
      <span aria-live="polite" className="sr-only">
        {shareState === "done"
          ? "Share link created and copied to the clipboard."
          : error ?? ""}
      </span>
    </div>
  );
}
