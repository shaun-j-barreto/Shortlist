import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkRateLimit,
  rateLimitBucket,
  rateLimitGate,
  secondsUntilBucketEnd,
} from "@/lib/db/queries/rate-limit";
import { RATE_LIMIT_WINDOW_MS } from "@/lib/constants";

const mocks = vi.hoisted(() => {
  const state: {
    inserted: { count: number }[];
    conflict: unknown;
    batchArgs: unknown[] | null;
  } = { inserted: [], conflict: null, batchArgs: null };

  const returning = vi.fn(() => ({ tag: "insert" }));
  const onConflictDoUpdate = vi.fn((config: unknown) => {
    state.conflict = config;
    return { returning };
  });
  const values = vi.fn(() => ({ onConflictDoUpdate }));
  const insert = vi.fn(() => ({ values }));

  const where = vi.fn(() => ({ tag: "delete" }));
  const remove = vi.fn(() => ({ where }));

  const batch = vi.fn(async (queries: unknown[]) => {
    state.batchArgs = queries;
    return [state.inserted, []];
  });

  return { state, returning, onConflictDoUpdate, values, insert, remove, batch };
});

vi.mock("@/lib/db", () => ({
  getDb: () => ({
    insert: mocks.insert,
    delete: mocks.remove,
    batch: mocks.batch,
  }),
}));

beforeEach(() => {
  mocks.state.inserted = [];
  mocks.state.conflict = null;
  mocks.state.batchArgs = null;
  vi.clearAllMocks();
});

describe("window helpers", () => {
  it("buckets time into fixed windows", () => {
    expect(rateLimitBucket(0)).toBe(0);
    expect(rateLimitBucket(RATE_LIMIT_WINDOW_MS - 1)).toBe(0);
    expect(rateLimitBucket(RATE_LIMIT_WINDOW_MS)).toBe(1);
  });

  it("reports the seconds left in the current window", () => {
    expect(secondsUntilBucketEnd(0)).toBe(RATE_LIMIT_WINDOW_MS / 1000);
    expect(secondsUntilBucketEnd(RATE_LIMIT_WINDOW_MS - 1_000)).toBe(1);
  });
});

describe("checkRateLimit", () => {
  it("allows a request inside the budget and reports what is left", async () => {
    mocks.state.inserted = [{ count: 1 }];

    const decision = await checkRateLimit("user-1", 0);

    expect(decision.allowed).toBe(true);
    expect(decision.remaining).toBe(9);
    expect(decision.retryAfterSeconds).toBe(0);
  });

  it("allows the final request of the window", async () => {
    mocks.state.inserted = [{ count: 10 }];

    const decision = await checkRateLimit("user-1", 0);

    expect(decision.allowed).toBe(true);
    expect(decision.remaining).toBe(0);
  });

  it("blocks once the conditional increment matches no row", async () => {
    mocks.state.inserted = [];

    const decision = await checkRateLimit("user-1", 0);

    expect(decision.allowed).toBe(false);
    expect(decision.remaining).toBe(0);
    expect(decision.retryAfterSeconds).toBe(RATE_LIMIT_WINDOW_MS / 1000);
  });

  it("prunes expired buckets in the same batch", async () => {
    mocks.state.inserted = [{ count: 1 }];

    await checkRateLimit("user-1", 0);

    expect(mocks.state.batchArgs).toHaveLength(2);
  });

  it("guards the increment with the request budget", async () => {
    mocks.state.inserted = [{ count: 1 }];

    await checkRateLimit("user-1", 0);

    expect(mocks.state.conflict).not.toBeNull();
    expect(mocks.state.conflict).toHaveProperty("setWhere");
  });
});

describe("limiter SQL", () => {
  it("renders the incremental guard as a conditional upsert", async () => {
    const { drizzle } = await import("drizzle-orm/neon-http");
    const { neon } = await import("@neondatabase/serverless");
    const { rateLimits } = await import("@/lib/db/schema");

    const db = drizzle(neon("postgres://user:pass@localhost:5432/shortlist"));
    const built = db
      .insert(rateLimits)
      .values({ userId: "user-1", bucket: 1, count: 1 })
      .onConflictDoUpdate({
        target: [rateLimits.userId, rateLimits.bucket],
        set: { count: rateLimits.count },
        setWhere: rateLimitGate(),
      })
      .toSQL();

    expect(built.sql).toContain("on conflict");
    expect(built.sql).toContain("where");
  });
});
