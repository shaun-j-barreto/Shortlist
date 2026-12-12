import { describe, expect, it } from "vitest";
import {
  currentPeriod,
  nextPeriodStart,
  secondsUntilReset,
  toQuotaSnapshot,
} from "@/lib/quota";
import { MONTHLY_ANALYSIS_QUOTA } from "@/lib/constants";

describe("quota helpers", () => {
  it("derives the period from the UTC month", () => {
    expect(currentPeriod(new Date("2026-12-12T09:00:00.000Z"))).toBe("2026-12");
    expect(currentPeriod(new Date("2027-01-01T00:00:00.000Z"))).toBe("2027-01");
  });

  it("rolls the reset over at the start of the next UTC month", () => {
    const reset = nextPeriodStart(new Date("2026-12-12T09:00:00.000Z"));
    expect(reset.toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });

  it("handles December to January without a year off-by-one", () => {
    const reset = nextPeriodStart(new Date("2026-12-31T23:59:59.000Z"));
    expect(reset.toISOString()).toBe("2027-01-01T00:00:00.000Z");
    expect(secondsUntilReset(new Date("2026-12-31T23:59:59.000Z"))).toBe(1);
  });

  it("reports remaining analyses and clamps at zero", () => {
    const now = new Date("2026-12-12T09:00:00.000Z");

    expect(toQuotaSnapshot(0, now)).toMatchObject({
      used: 0,
      limit: MONTHLY_ANALYSIS_QUOTA,
      remaining: MONTHLY_ANALYSIS_QUOTA,
      period: "2026-12",
      resetAt: "2027-01-01T00:00:00.000Z",
    });

    expect(toQuotaSnapshot(3, now).remaining).toBe(
      MONTHLY_ANALYSIS_QUOTA - 3,
    );
    expect(toQuotaSnapshot(11, now).remaining).toBe(0);
    expect(toQuotaSnapshot(-2, now).used).toBe(0);
  });
});
