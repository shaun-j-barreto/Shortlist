import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  nextReservedCount,
  quotaReservationGate,
  reserveUsage,
  settleUsage,
  STALE_RESERVATION_SECONDS,
} from "@/lib/db/queries/usage";

type ConflictConfig = {
  target: unknown;
  set: Record<string, unknown>;
  setWhere: unknown;
};

const mocks = vi.hoisted(() => {
  const state: {
    rows: { reserved: number }[];
    conflict: ConflictConfig | null;
    updateSet: Record<string, unknown> | null;
  } = { rows: [], conflict: null, updateSet: null };

  const returning = vi.fn(async () => state.rows);
  const onConflictDoUpdate = vi.fn((config: ConflictConfig) => {
    state.conflict = config;
    return { returning };
  });
  const values = vi.fn(() => ({ onConflictDoUpdate }));
  const insert = vi.fn(() => ({ values }));

  const where = vi.fn(async () => undefined);
  const set = vi.fn((value: Record<string, unknown>) => {
    state.updateSet = value;
    return { where };
  });
  const update = vi.fn(() => ({ set }));

  return { state, returning, onConflictDoUpdate, values, insert, set, update };
});

vi.mock("@/lib/db", () => ({
  getDb: () => ({ insert: mocks.insert, update: mocks.update }),
}));

beforeEach(() => {
  mocks.state.rows = [];
  mocks.state.conflict = null;
  mocks.state.updateSet = null;
  vi.clearAllMocks();
});

describe("reserveUsage", () => {
  it("claims a unit when Postgres admits the request", async () => {
    mocks.state.rows = [{ reserved: 1 }];

    await expect(reserveUsage("user-1", "2026-12")).resolves.toBe(true);
  });

  it("refuses when the conditional update matched no row", async () => {
    mocks.state.rows = [];

    await expect(reserveUsage("user-1", "2026-12")).resolves.toBe(false);
  });

  it("guards the conflict update with the quota predicate", async () => {
    mocks.state.rows = [{ reserved: 1 }];

    await reserveUsage("user-1", "2026-12");

    expect(mocks.state.conflict).not.toBeNull();
    expect(mocks.state.conflict?.setWhere).toBeDefined();
    expect(mocks.state.conflict?.set.reserved).toBeDefined();
    expect(mocks.state.conflict?.set.reservedAt).toBeDefined();
  });
});

describe("settleUsage", () => {
  it("moves a reservation into the settled count on success", async () => {
    await settleUsage("user-1", "2026-12", true);

    expect(mocks.state.updateSet).not.toBeNull();
    expect(mocks.state.updateSet).toHaveProperty("count");
    expect(mocks.state.updateSet).toHaveProperty("reserved");
  });

  it("releases the reservation without charging on failure", async () => {
    await settleUsage("user-1", "2026-12", false);

    expect(mocks.state.updateSet).toHaveProperty("reserved");
    expect(mocks.state.updateSet).not.toHaveProperty("count");
  });
});

describe("reservation SQL", () => {
  it("renders a parameterised clause that Postgres accepts", async () => {
    const { drizzle } = await import("drizzle-orm/neon-http");
    const { neon } = await import("@neondatabase/serverless");
    const { usageCounters } = await import("@/lib/db/schema");

    const db = drizzle(neon("postgres://user:pass@localhost:5432/shortlist"));
    const built = db
      .insert(usageCounters)
      .values({
        userId: "user-1",
        period: "2026-12",
        count: 0,
        reserved: 1,
        reservedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [usageCounters.userId, usageCounters.period],
        set: { reserved: nextReservedCount(), reservedAt: new Date() },
        setWhere: quotaReservationGate(),
      })
      .toSQL();

    expect(built.sql).toContain("on conflict");
    expect(built.sql).toContain("make_interval");
    expect(built.sql).toContain("where");
    expect(built.params).toContain(STALE_RESERVATION_SECONDS);
  });
});
