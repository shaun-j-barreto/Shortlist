import { and, eq, sql } from "drizzle-orm";
import { MONTHLY_ANALYSIS_QUOTA } from "@/lib/constants";
import { getDb } from "@/lib/db";
import { usageCounters } from "@/lib/db/schema";
import {
  currentPeriod,
  toQuotaSnapshot,
  type QuotaSnapshot,
} from "@/lib/quota";

/**
 * A reservation older than this is presumed dead: the request that claimed it
 * was killed mid-flight (timeout, deploy, instance eviction). It must be longer
 * than the route's `maxDuration` (120s), or a live request could have its own
 * claim reclaimed inside the model call.
 */
export const STALE_RESERVATION_SECONDS = 180;

function staleReservation() {
  return sql`(${usageCounters.reservedAt} IS NULL OR ${usageCounters.reservedAt} < now() - make_interval(secs => ${STALE_RESERVATION_SECONDS}))`;
}

/**
 * The admission rule, evaluated by Postgres inside `ON CONFLICT ... DO UPDATE`.
 * Because the condition runs under the row lock, two concurrent requests can
 * never both spend the final unit of quota.
 *
 * Allowed when the settled count still has room AND either the previous
 * reservation is stale (reclaim it) or the in-flight work still fits.
 */
export function quotaReservationGate(limit = MONTHLY_ANALYSIS_QUOTA) {
  return sql`${usageCounters.count} < ${limit} AND (${staleReservation()} OR ${usageCounters.count} + ${usageCounters.reserved} < ${limit})`;
}

/**
 * Stale reservations are discarded rather than accumulated: otherwise every
 * killed request would permanently consume a unit of the user's quota.
 */
export function nextReservedCount() {
  return sql`CASE WHEN ${staleReservation()} THEN 1 ELSE ${usageCounters.reserved} + 1 END`;
}

/**
 * Claims one unit of quota before the expensive work starts.
 *
 * @returns `true` when the request may proceed, `false` when the quota is
 * exhausted. A failed claim must not be settled.
 */
export async function reserveUsage(
  userId: string,
  period = currentPeriod(),
): Promise<boolean> {
  const db = getDb();
  const rows = await db
    .insert(usageCounters)
    .values({ userId, period, count: 0, reserved: 1, reservedAt: new Date() })
    .onConflictDoUpdate({
      target: [usageCounters.userId, usageCounters.period],
      set: { reserved: nextReservedCount(), reservedAt: new Date() },
      setWhere: quotaReservationGate(),
    })
    .returning({ reserved: usageCounters.reserved });

  return rows.length > 0;
}

/**
 * Settles a claim made by `reserveUsage`. `ok` moves the reservation into the
 * settled count; a failed analysis releases it without charging the user.
 */
export async function settleUsage(
  userId: string,
  period: string,
  ok: boolean,
): Promise<void> {
  const db = getDb();
  const release = sql`GREATEST(${usageCounters.reserved} - 1, 0)`;

  await db
    .update(usageCounters)
    .set(
      ok
        ? { count: sql`${usageCounters.count} + 1`, reserved: release }
        : { reserved: release },
    )
    .where(
      and(
        eq(usageCounters.userId, userId),
        eq(usageCounters.period, period),
      ),
    );
}

/**
 * Quota snapshot for the UI. In-flight claims are counted as used so the form
 * cannot advertise a unit that another tab has already reserved.
 */
export async function getQuotaSnapshot(
  userId: string,
  now = new Date(),
): Promise<QuotaSnapshot> {
  const db = getDb();
  const period = currentPeriod(now);
  const rows = await db
    .select({
      count: usageCounters.count,
      reserved: usageCounters.reserved,
    })
    .from(usageCounters)
    .where(
      and(eq(usageCounters.userId, userId), eq(usageCounters.period, period)),
    )
    .limit(1);

  const row = rows[0];
  const used = (row?.count ?? 0) + (row?.reserved ?? 0);

  return toQuotaSnapshot(used, now);
}
