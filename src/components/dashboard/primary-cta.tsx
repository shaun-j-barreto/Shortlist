"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { authClient } from "@/lib/auth/client";
import { cn } from "@/lib/utils";

type Variant = "primary" | "compact" | "inverse" | "outline";

const variants: Record<Variant, string> = {
  primary:
    "h-12 gap-3 bg-accent-strong px-6 text-sm font-semibold text-white hover:bg-ink",
  compact:
    "h-9 gap-2 bg-ink px-4 font-mono text-[10px] uppercase tracking-[0.16em] text-white hover:bg-accent-strong",
  inverse:
    "h-12 gap-3 border border-white/30 px-6 text-sm font-semibold text-white hover:bg-white hover:text-ink",
  outline:
    "h-12 gap-3 border border-ink bg-transparent px-6 text-sm font-semibold text-ink hover:bg-ink hover:text-white",
};

type PrimaryCtaProps = {
  variant?: Variant;
  className?: string;
  signedInLabel?: string;
  signedOutLabel?: string;
};

/**
 * The public entry point. Signing in comes before analyzing, so a guest is
 * never shown an upload form they cannot submit. The analyze modal only exists
 * inside the signed-in shell.
 */
export function PrimaryCta({
  variant = "primary",
  className,
  signedInLabel = "Open dashboard",
  signedOutLabel = "Sign in to analyze",
}: PrimaryCtaProps) {
  const { data, isPending } = authClient.useSession();

  if (isPending) {
    // Render the signed-out link immediately so the header never collapses
    // into empty space; the label swaps once the session resolves.
    return (
      <Link
        href="/login?next=/dashboard"
        aria-busy="true"
        className={cn(
          "inline-flex items-center justify-center transition-colors duration-150",
          variants[variant],
          className,
        )}
      >
        <span>{signedOutLabel}</span>
        <ArrowUpRight className="ml-3 h-4 w-4" strokeWidth={1.75} aria-hidden />
      </Link>
    );
  }

  const href = data ? "/dashboard" : "/login?next=/dashboard";

  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center justify-center transition-colors duration-150",
        variants[variant],
        className,
      )}
    >
      <span>{data ? signedInLabel : signedOutLabel}</span>
      <ArrowUpRight className="h-4 w-4" strokeWidth={1.75} aria-hidden />
    </Link>
  );
}
