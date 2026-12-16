import { describe, expect, it } from "vitest";
import { questionTarget } from "@/lib/analyzer/question-target";
import {
  MAX_MOCK_QUESTIONS,
  MIN_MOCK_QUESTIONS,
} from "@/lib/constants";

describe("questionTarget", () => {
  it("scales with bullets and words", () => {
    expect(questionTarget({ bulletCount: 12, wordCount: 480 }).target).toBe(18);
    expect(questionTarget({ bulletCount: 8, wordCount: 320 }).target).toBe(14);
    expect(questionTarget({ bulletCount: 4, wordCount: 160 }).target).toBe(9);
  });

  it("never asks for fewer than a short resume can answer", () => {
    const thin = questionTarget({ bulletCount: 1, wordCount: 90 });

    expect(thin.target).toBe(6);
    expect(thin.low).toBe(MIN_MOCK_QUESTIONS);
  });

  it("never exceeds the output budget", () => {
    const rich = questionTarget({ bulletCount: 40, wordCount: 5_000 });

    expect(rich.target).toBe(18);
    expect(rich.high).toBe(MAX_MOCK_QUESTIONS);
  });

  it("keeps the range inside the schema bounds", () => {
    for (const bulletCount of [0, 3, 6, 12, 30]) {
      for (const wordCount of [40, 150, 400, 1_200]) {
        const range = questionTarget({ bulletCount, wordCount });

        expect(range.low).toBeGreaterThanOrEqual(MIN_MOCK_QUESTIONS);
        expect(range.high).toBeLessThanOrEqual(MAX_MOCK_QUESTIONS);
        expect(range.low).toBeLessThanOrEqual(range.high);
        expect(range.target).toBeGreaterThanOrEqual(6);
        expect(range.target).toBeLessThanOrEqual(18);
      }
    }
  });

  it("ignores negative telemetry", () => {
    expect(questionTarget({ bulletCount: -3, wordCount: -50 }).target).toBe(6);
  });
});
