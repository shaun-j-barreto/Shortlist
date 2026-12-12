"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useModal } from "@/components/ui/resumeModal/animated-modal";
import { authClient } from "@/lib/auth/client";

const EDITABLE_SELECTOR =
  "input, textarea, select, [contenteditable='true'], [role='textbox']";

export function KeyboardShortcuts() {
  const { open, setOpen } = useModal();
  const { data: session, isPending } = authClient.useSession();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (open || isPending || event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) {
        return;
      }
      if (event.key.toLowerCase() !== "a") return;

      const target = event.target;
      if (target instanceof HTMLElement && target.closest(EDITABLE_SELECTOR)) {
        return;
      }

      event.preventDefault();

      if (!session) {
        const next = pathname && pathname.length > 0 ? pathname : "/";
        router.push(`/login?next=${encodeURIComponent(next)}`);
        return;
      }

      setOpen(true);
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isPending, session, pathname, router, setOpen]);

  return (
    <span className="inline-flex items-center gap-2">
      <span>Press</span>
      <kbd className="inline-flex h-5 min-w-5 items-center justify-center border border-hairline bg-surface px-1 font-mono text-[10px] text-ink">
        A
      </kbd>
      <span>to analyze</span>
    </span>
  );
}
