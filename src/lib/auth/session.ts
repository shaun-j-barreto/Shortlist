import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "./server";

export type Session = NonNullable<
  Awaited<ReturnType<ReturnType<typeof getAuth>["api"]["getSession"]>>
>;

export async function getSession(): Promise<Session | null> {
  // Read request headers before touching the auth config: this marks the
  // calling route as dynamic even when the environment is not configured yet.
  const requestHeaders = await headers();
  return getAuth().api.getSession({ headers: requestHeaders });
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
