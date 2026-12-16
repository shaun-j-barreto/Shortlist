"use client";

import Image from "next/image";
import Link from "next/link";
import { authClient } from "@/lib/auth/client";

export function AccountMenu() {
  const { data, isPending } = authClient.useSession();

  if (isPending) {
    return (
      <span
        aria-hidden
        className="h-8 w-8 animate-pulse motion-reduce:animate-none border border-hairline bg-hairline/40"
      />
    );
  }

  if (!data) {
    return (
      <Link
        href="/login"
        className="inline-flex h-9 items-center font-mono text-[10px] uppercase tracking-[0.16em] text-muted transition-colors hover:text-ink"
      >
        Sign in
      </Link>
    );
  }

  const initial = (data.user.name || data.user.email || "?")
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <Link
      href="/dashboard"
      aria-label={`Workspace — ${data.user.name}`}
      className="inline-flex items-center gap-2 border border-hairline bg-surface px-1.5 py-1 transition-colors hover:border-ink"
    >
      {data.user.image ? (
        <Image
          src={data.user.image}
          alt=""
          width={28}
          height={28}
          className="h-7 w-7 object-cover"
          referrerPolicy="no-referrer"
        />
      ) : (
        <span className="flex h-7 w-7 items-center justify-center bg-ink font-mono text-[11px] text-white">
          {initial}
        </span>
      )}
      <span className="hidden max-w-[120px] truncate text-xs font-medium text-ink md:inline">
        {data.user.name}
      </span>
    </Link>
  );
}
