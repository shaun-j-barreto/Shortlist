const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_RE = /\+?\d[\d\s().-]{7,}\d/g;
const URL_RE = /https?:\/\/\S+/gi;
/** Bare profile URLs, as they appear on a resume without a scheme. */
const PROFILE_RE =
  /\b(?:www\.)?(?:linkedin\.com|github\.com|gitlab\.com)\/\S+/gi;

/** Strings longer than this are dropped rather than shipped to a third party. */
const MAX_STRING = 200;

/**
 * Redacts the shapes that leak identity from a resume: email addresses, phone
 * numbers, and URLs (LinkedIn/GitHub handles live inside them).
 */
export function scrubText(value: string): string {
  const redacted = value
    .replace(EMAIL_RE, "[email]")
    .replace(PROFILE_RE, "[url]")
    .replace(URL_RE, "[url]")
    .replace(PHONE_RE, "[phone]");

  return redacted.length > MAX_STRING
    ? `${redacted.slice(0, MAX_STRING)}…[truncated]`
    : redacted;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * Walks an event payload and scrubs every string. This is deliberately
 * aggressive: an error report is worth less than a leaked resume, so anything
 * unrecognised is either redacted or dropped instead of sent.
 */
export function scrubPayload<T>(value: T, depth = 0): T {
  if (depth > 8) return "[depth-limit]" as T;

  if (typeof value === "string") return scrubText(value) as T;
  if (typeof value === "number" || typeof value === "boolean" || value === null) {
    return value;
  }
  if (value === undefined) return value;

  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => scrubPayload(item, depth + 1)) as T;
  }

  if (isPlainObject(value)) {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (key.toLowerCase() === "request" || key.toLowerCase() === "data") {
        result[key] = "[omitted]";
        continue;
      }
      result[key] = scrubPayload(entry, depth + 1);
    }
    return result as T;
  }

  // Functions, class instances, and DOM nodes: not worth serialising.
  return "[omitted]" as T;
}
