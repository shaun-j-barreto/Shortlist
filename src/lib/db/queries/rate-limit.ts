import { and, eq, lt, sql } from "drizzle-orm";
import { RATE_LIMIT_MAX_REQUESTS, RATE_LIMIT_WINDOW_MS } from "@/lib/constants";
import { getDb } from "@/lib/db";
import { rateLimits } from "@/lib/db/schema";

export type RateLimitDecision = {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
};

/** Fixed window index, e.g. `floor(epochMs / 15 minutes)`. */
export function rateLimitBucket(nowMs = Date.now()): number {
  return Math.floor(nowMs / RATE_LIMIT_WINDOW_MS);
}

/** Whole seconds until the current window rolls over. */
export function secondsUntilBucketEnd(nowMs = Date.now()): number {
  const end = (rateLimitBucket(nowMs) + 1) * RATE_LIMIT_WINDOW_MS;
  return Math.max(1, Math.ceil((end - nowMs) / 1000));
}

/**
 * The admission rule for the burst limiter, evaluated inside the upsert so the
 * increment and the check happen in one statement.
 */
export function rateLimitGate(maxRequests = RATE_LIMIT_MAX_REQUESTS) {
  return sql`${rateLimits.count} < ${maxRequests}`;
}

/**
 * Durable per-user burst limiter.
 *
 * A fixed window (one row per user per window) can burst across a boundary,
 * which is fine for abuse protection. Unlike the previous in-memory limiter it
 * survives cold starts and spans every serverless instance.
 *
 * Stale buckets are deleted in the same batch, so the table only ever holds
 * one row per active user plus the current window.
 */
export async function checkRateLimit(
  userId: string,
  nowMs = Date.now(),
): Promise<RateLimitDecision> {
  const db = getDb();
  const bucket = rateLimitBucket(nowMs);

  const [inserted] = await db.batch([
    db
      .insert(rateLimits)
      .values({ userId, bucket, count: 1 })
      .onConflictDoUpdate({
        target: [rateLimits.userId, rateLimits.bucket],
        set: { count: sql`${rateLimits.count} + 1` },
        setWhere: rateLimitGate(),
      })
      .returning({ count: rateLimits.count }),
    db
      .delete(rateLimits)
      .where(and(eq(rateLimits.userId, userId), lt(rateLimits.bucket, bucket))),
  ]);

  const used = inserted[0]?.count;

  if (used === undefined) {
    return {
      allowed: false,
      retryAfterSeconds: secondsUntilBucketEnd(nowMs),
      remaining: 0,
    };
  }

  return {
    allowed: true,
    retryAfterSeconds: 0,
    remaining: Math.max(0, RATE_LIMIT_MAX_REQUESTS - used),
  };
}
