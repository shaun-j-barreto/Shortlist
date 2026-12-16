import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { logEvent } from "@/lib/analyzer/log";
import { AuthUnavailableError } from "./errors";
import { getAuth } from "./server";

export type Session = NonNullable<
  Awaited<ReturnType<ReturnType<typeof getAuth>["api"]["getSession"]>>
>;

/** One retry, short enough that a cold start is invisible to the visitor. */
export const SESSION_RETRY_DELAY_MS = 200;

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "UnknownError";
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Authoritative session lookup.
 *
 * A transient database failure is retried once. If it still fails we throw
 * `AuthUnavailableError` rather than returning `null`: returning null would
 * look exactly like being signed out and bounce the visitor to the login page,
 * which is both wrong and confusing. The workspace error boundary renders a
 * "temporarily unavailable" page with a working retry instead.
 */
export async function getSession(): Promise<Session | null> {
  // Read request headers before touching the auth config: this marks the
  // calling route as dynamic even when the environment is not configured yet.
  const requestHeaders = await headers();

  try {
    return await getAuth().api.getSession({ headers: requestHeaders });
  } catch (firstError) {
    logEvent("auth_session_retry", { errorName: errorName(firstError) });
  }

  await wait(SESSION_RETRY_DELAY_MS);

  try {
    return await getAuth().api.getSession({ headers: requestHeaders });
  } catch (retryError) {
    logEvent("auth_session_failed", { errorName: errorName(retryError) });
    throw new AuthUnavailableError();
  }
}

/**
 * Server-side guard for pages and layouts. The middleware is only an
 * optimistic cookie check; this is the authoritative session lookup.
 */
export async function requireSession(nextPath: string): Promise<Session> {
  const session = await getSession();
  if (!session) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }
  return session;
}
