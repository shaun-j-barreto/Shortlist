import {
  MAX_MOCK_QUESTIONS,
  MIN_MOCK_QUESTIONS,
} from "@/lib/constants";
import type { DeterministicTelemetry } from "./types";

export type QuestionTarget = {
  /** What the prompt asks for. */
  target: number;
  /** Accepted range the prompt states as a tolerance. */
  low: number;
  high: number;
};

type Substance = Pick<DeterministicTelemetry, "bulletCount" | "wordCount">;

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

/**
 * How many clarification questions a resume can honestly support.
 *
 * Every question must point at a real line, so question count has to follow the
 * amount of material: a two-internship resume cannot support eighteen without
 * inventing. Bullets carry most of the signal; words fill in for prose resumes
 * that have few explicit bullets.
 *
 *   12 bullets, 480 words -> 18
 *    8 bullets, 320 words -> 14
 *    4 bullets, 160 words ->  9
 */
export function questionTarget(substance: Substance): QuestionTarget {
  const raw =
    4 +
    Math.round(Math.max(0, substance.bulletCount) * 0.9) +
    Math.round(Math.max(0, substance.wordCount) / 120);

  const target = clamp(raw, 6, 18);

  return {
    target,
    low: Math.max(MIN_MOCK_QUESTIONS, target - 2),
    high: Math.min(MAX_MOCK_QUESTIONS, target + 2),
  };
}
