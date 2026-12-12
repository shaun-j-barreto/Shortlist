import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { usageCounters } from "@/lib/db/schema";
import {
  currentPeriod,
  toQuotaSnapshot,
  type QuotaSnapshot,
} from "@/lib/quota";

export async function getUsageCount(
  userId: string,
  period = currentPeriod(),
): Promise<number> {
  const db = getDb();
  const rows = await db
    .select({ count: usageCounters.count })
    .from(usageCounters)
    .where(
      and(eq(usageCounters.userId, userId), eq(usageCounters.period, period)),
    )
    .limit(1);

  return rows[0]?.count ?? 0;
}

export async function incrementUsage(
  userId: string,
  period = currentPeriod(),
): Promise<number> {
  const db = getDb();
  const rows = await db
    .insert(usageCounters)
    .values({ userId, period, count: 1 })
    .onConflictDoUpdate({
      target: [usageCounters.userId, usageCounters.period],
      set: { count: sql`${usageCounters.count} + 1` },
    })
    .returning({ count: usageCounters.count });

  return rows[0]?.count ?? 1;
}

export async function getQuotaSnapshot(
  userId: string,
  now = new Date(),
): Promise<QuotaSnapshot> {
  const used = await getUsageCount(userId, currentPeriod(now));
  return toQuotaSnapshot(used, now);
}
