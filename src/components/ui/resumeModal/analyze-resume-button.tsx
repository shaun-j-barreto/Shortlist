"use client";

import type { ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { useModal } from "@/components/ui/resumeModal/animated-modal";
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

type AnalyzeResumeButtonProps = {
  variant?: Variant;
  className?: string;
  children?: ReactNode;
};

export function AnalyzeResumeButton({
  variant = "primary",
  className,
  children,
}: AnalyzeResumeButtonProps) {
  const { open, setOpen } = useModal();
  const { data: session, isPending } = authClient.useSession();
  const pathname = usePathname();
  const router = useRouter();

  function handleClick() {
    if (isPending) return;

    if (!session) {
      // Signing in comes first; the dashboard is where analysis happens.
      const next = pathname && pathname.startsWith("/dashboard")
        ? pathname
        : "/dashboard";
      router.push(`/login?next=${encodeURIComponent(next)}`);
      return;
    }

    setOpen(true);
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isPending}
      aria-haspopup="dialog"
      aria-expanded={open}
      className={cn(
        "inline-flex items-center justify-center transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50",
        variants[variant],
        className,
      )}
    >
      <span>{children ?? "Analyze resume"}</span>
      <ArrowUpRight className="h-4 w-4" strokeWidth={1.75} aria-hidden />
    </button>
  );
}
