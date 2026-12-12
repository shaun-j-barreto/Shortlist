"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Trash2 } from "lucide-react";
import { authClient } from "@/lib/auth/client";

export function DeleteAccountButton() {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setPending(true);
    setError(null);

    try {
      const result = await authClient.deleteUser({ callbackURL: "/" });

      if (result.error) {
        setError(
          result.error.message ??
            "The account could not be deleted. Sign out, sign back in, and retry.",
        );
        setPending(false);
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("The account could not be deleted. Retry.");
      setPending(false);
    }
  }

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="inline-flex h-10 items-center gap-2 border border-hairline bg-surface px-4 text-sm font-medium text-danger-strong transition-colors hover:border-danger/60"
      >
        <Trash2 className="h-4 w-4" aria-hidden />
        Delete account
      </button>
    );
  }

  return (
    <div>
      <p className="text-xs leading-relaxed text-muted">
        This removes your account, sessions, and all saved reports. It cannot be
        undone.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void handleDelete()}
          disabled={pending}
          className="inline-flex h-10 items-center gap-2 border border-danger/60 bg-danger/5 px-4 text-sm font-semibold text-danger-strong transition-colors hover:bg-danger/10 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? (
            <LoaderCircle
              className="h-4 w-4 animate-spin motion-reduce:animate-none"
              aria-hidden
            />
          ) : (
            <Trash2 className="h-4 w-4" aria-hidden />
          )}
          {pending ? "Deleting…" : "Confirm deletion"}
        </button>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          disabled={pending}
          className="inline-flex h-10 items-center border border-hairline px-4 text-sm font-medium text-muted transition-colors hover:border-ink hover:text-ink disabled:opacity-60"
        >
          Cancel
        </button>
      </div>
      {error ? (
        <p role="alert" className="mt-3 text-xs leading-relaxed text-danger-strong">
          {error}
        </p>
      ) : null}
    </div>
  );
}
