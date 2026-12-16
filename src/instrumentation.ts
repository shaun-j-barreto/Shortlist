import * as Sentry from "@sentry/nextjs";
import { scrubPayload } from "@/lib/observability/scrub";
import { SENTRY_DATA_COLLECTION } from "@/lib/observability/sentry-options";

/**
 * Server-side error reporting. Inert unless `SENTRY_DSN` is set, so local
 * development and CI never send anything anywhere.
 *
 * `sendDefaultPii` is off and every event passes through the scrubber before
 * it leaves the process: no resume text, file names, emails, or URLs.
 */
export async function register(): Promise<void> {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return;

  Sentry.init({
    dsn,
    dataCollection: SENTRY_DATA_COLLECTION,
    tracesSampleRate: 0,
    beforeSend(event) {
      return scrubPayload(event);
    },
  });
}

/**
 * Next calls this for unhandled server errors. Stay silent when no DSN is
 * configured so local runs and CI do not log "no client configured".
 */
export const onRequestError: typeof Sentry.captureRequestError = async (
  ...args
) => {
  if (!process.env.SENTRY_DSN) return;
  await Sentry.captureRequestError(...args);
};
