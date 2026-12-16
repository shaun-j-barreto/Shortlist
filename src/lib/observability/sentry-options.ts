import type { ExhaustiveDataCollection } from "@sentry/nextjs";

/**
 * Sentry v11 replaced `sendDefaultPii` with per-category collection controls.
 * We turn every category off: this app handles resumes, so the safe default is
 * "send the stack trace and a digest, nothing else".
 *
 * `satisfies ExhaustiveDataCollection` is intentional. A minor SDK upgrade that
 * adds a new category will fail the typecheck instead of silently starting to
 * collect something new.
 */
export const SENTRY_DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
  frameContextLines: 0,
} satisfies ExhaustiveDataCollection;
