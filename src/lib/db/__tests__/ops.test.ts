import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getOpsMetrics,
  recordOpsEvent,
  utcDay,
} from "@/lib/db/queries/ops";

type Query = {
  groupBy: () => Promise<unknown[]>;
  then: (resolve: (value: unknown[]) => unknown) => unknown;
};

const mocks = vi.hoisted(() => {
  const state = {
    selectCount: 0,
    aggregate: null as Record<string, unknown> | null,
    events: [] as { event: string; count: number }[],
    conflict: null as unknown,
    insertedValues: null as unknown,
  };

  function makeQuery(value: unknown[]): Query {
    return {
      groupBy: async () => value,
      then: (resolve) => Promise.resolve(value).then(resolve),
    };
  }

  const from = vi.fn(() => ({
    where: vi.fn(() => {
      state.selectCount += 1;
      return state.selectCount === 1
        ? makeQuery(state.aggregate ? [state.aggregate] : [])
        : makeQuery(state.events);
    }),
  }));

  const select = vi.fn(() => ({ from }));

  const onConflictDoUpdate = vi.fn((config: unknown) => {
    state.conflict = config;
    return Promise.resolve();
  });
  const values = vi.fn((input: unknown) => {
    state.insertedValues = input;
    return { onConflictDoUpdate };
  });
  const insert = vi.fn(() => ({ values }));

  return { state, select, from, insert, values, onConflictDoUpdate };
});

vi.mock("@/lib/db", () => ({
  getDb: () => ({ select: mocks.select, insert: mocks.insert }),
}));

beforeEach(() => {
  mocks.state.selectCount = 0;
  mocks.state.aggregate = null;
  mocks.state.events = [];
  mocks.state.conflict = null;
  mocks.state.insertedValues = null;
  vi.clearAllMocks();
});

describe("utcDay", () => {
  it("formats a UTC calendar day", () => {
    expect(utcDay(new Date("2026-03-04T23:59:59.000Z"))).toBe("2026-03-04");
  });
});

describe("recordOpsEvent", () => {
  it("upserts a daily counter and increments on conflict", async () => {
    await recordOpsEvent("dedupe_hit", "2026-03-04");

    expect(mocks.state.insertedValues).toEqual({
      event: "dedupe_hit",
      day: "2026-03-04",
      count: 1,
    });
    expect(mocks.state.conflict).toHaveProperty("set");
  });
});

describe("getOpsMetrics", () => {
  it("returns nulls and zero rates when there is no data", async () => {
    const metrics = await getOpsMetrics(7);

    expect(metrics.retainedReports).toBe(0);
    expect(metrics.p50LatencyMs).toBeNull();
    expect(metrics.p95LatencyMs).toBeNull();
    expect(metrics.retryRate).toBe(0);
    expect(metrics.validationFailureRate).toBe(0);
    expect(metrics.lowScoreShare).toBe(0);
    expect(metrics.estimatedCostPerAnalysisUsd).toBeNull();
    expect(metrics.events).toEqual([]);
  });

  it("computes retry, low-score, and validation rates", async () => {
    mocks.state.aggregate = {
      total: 20,
      p50: 1_500,
      p95: 4_200,
      retried: 3,
      withAttempts: 20,
      avgInput: 10_000,
      avgOutput: 2_000,
      avgScore: 61,
      lowScores: 5,
    };
    mocks.state.events = [
      { event: "analysis_completed", count: 18 },
      { event: "dedupe_hit", count: 10 },
      { event: "quota_exceeded", count: 5 },
      { event: "rate_limited", count: 5 },
      { event: "validation_rejected", count: 2 },
    ];

    const metrics = await getOpsMetrics(7);

    expect(metrics.p50LatencyMs).toBe(1_500);
    expect(metrics.p95LatencyMs).toBe(4_200);
    expect(metrics.retryRate).toBe(15);
    expect(metrics.lowScoreShare).toBe(25);
    // 2 validation failures / (18 completed + 2 rejected).
    expect(metrics.validationFailureRate).toBe(10);
    expect(metrics.events).toContainEqual({ event: "dedupe_hit", count: 10 });
  });

  it("estimates cost from the published token prices", async () => {
    mocks.state.aggregate = {
      total: 2,
      p50: 1_000,
      p95: 2_000,
      retried: 0,
      withAttempts: 2,
      avgInput: 1_000_000,
      avgOutput: 1_000_000,
      avgScore: 70,
      lowScores: 0,
    };

    const metrics = await getOpsMetrics(1);

    // 1M input at $0.30/M + 1M output at $2.50/M = $2.80.
    expect(metrics.estimatedCostPerAnalysisUsd).toBe(2.8);
  });
});
