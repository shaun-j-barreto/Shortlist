"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, LayoutDashboard, LogOut, User } from "lucide-react";
import { authClient } from "@/lib/auth/client";

export function UserMenu() {
  const { data, isPending } = authClient.useSession();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: MouseEvent | TouchEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (isPending) {
    return (
      <span
        aria-hidden
        className="h-9 w-[132px] animate-pulse border border-hairline bg-hairline/40 motion-reduce:animate-none"
      />
    );
  }

  if (!data) {
    return (
      <Link
        href="/login?next=/dashboard"
        className="inline-flex h-9 items-center border border-hairline bg-surface px-3 font-mono text-[10px] uppercase tracking-[0.14em] text-ink transition-colors hover:border-ink"
      >
        Sign in
      </Link>
    );
  }

  const initial = (data.user.name || data.user.email || "?")
    .trim()
    .charAt(0)
    .toUpperCase();

  async function handleSignOut() {
    setOpen(false);
    await authClient.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        className="inline-flex h-9 items-center gap-2 border border-hairline bg-surface px-1.5 transition-colors hover:border-ink"
      >
        {data.user.image ? (
          <Image
            src={data.user.image}
            alt=""
            width={28}
            height={28}
            className="h-6 w-6 object-cover"
            referrerPolicy="no-referrer"
          />
        ) : (
          <span className="flex h-6 w-6 items-center justify-center bg-ink font-mono text-[11px] text-white">
            {initial}
          </span>
        )}
        <span className="hidden max-w-[110px] truncate text-xs font-medium text-ink sm:inline">
          {data.user.name}
        </span>
        <ChevronDown className="h-3 w-3 text-muted" aria-hidden />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Account"
          className="absolute right-0 top-[calc(100%+6px)] z-[60] w-56 border border-hairline bg-surface p-1"
        >
          <Link
            href="/dashboard"
            role="menuitem"
            className="flex items-center gap-2 px-3 py-2 text-sm text-ink transition-colors hover:bg-canvas"
          >
            <LayoutDashboard className="h-3.5 w-3.5 text-muted" aria-hidden />
            Dashboard
          </Link>
          <Link
            href="/account"
            role="menuitem"
            className="flex items-center gap-2 px-3 py-2 text-sm text-ink transition-colors hover:bg-canvas"
          >
            <User className="h-3.5 w-3.5 text-muted" aria-hidden />
            Account settings
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={() => void handleSignOut()}
            className="flex w-full items-center gap-2 border-t border-hairline px-3 py-2 text-left text-sm text-muted transition-colors hover:bg-canvas hover:text-ink"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden />
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}
