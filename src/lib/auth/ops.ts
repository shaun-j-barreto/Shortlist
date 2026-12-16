import { notFound } from "next/navigation";
import { getSession, type Session } from "./session";

function allowlist(): string[] {
  return (process.env.OPS_EMAILS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Ops access is an email allowlist, not a role. Anything that is not explicitly
 * allowed gets a 404 rather than a 403: an unauthorized visitor should not
 * learn that the route exists, and there is nothing to grant them later.
 */
export async function requireOpsSession(): Promise<Session> {
  const session = await getSession();
  const allowed = allowlist();

  if (allowed.length === 0) notFound();
  if (!session) notFound();
  if (!allowed.includes(session.user.email.toLowerCase())) notFound();

  return session;
}
