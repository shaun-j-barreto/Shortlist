/**
 * Sanitizes the `next` query param used after sign-in so it can only point at
 * an internal path. Rejects absolute URLs, protocol-relative URLs, and the
 * login page itself.
 */
export function safeNextPath(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;

  if (!raw || !raw.startsWith("/")) return "/";
  if (raw.startsWith("//") || raw.startsWith("/\\")) return "/";
  if (raw.startsWith("/login")) return "/";

  return raw;
}
