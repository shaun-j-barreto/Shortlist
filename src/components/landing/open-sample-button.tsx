"use client";

import { useRouter } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { openSampleReport } from "@/lib/client/open-sample";

export function OpenSampleButton() {
  const router = useRouter();

  return (
    <button
      type="button"
      onClick={() => openSampleReport(router.push)}
      className="inline-flex h-10 items-center gap-2 border border-hairline bg-surface px-4 font-mono text-[9px] uppercase tracking-[0.14em] text-ink transition-colors hover:border-ink"
    >
      Open the full specimen report
      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
    </button>
  );
}
