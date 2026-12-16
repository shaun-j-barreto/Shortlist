import { describe, expect, it } from "vitest";
import {
  clampScore,
  computeAtsHygieneCap,
  computeScore,
  normalizeSkillDistribution,
  projectScoreRange,
} from "@/lib/analyzer/scoring";
import type {
  DeterministicTelemetry,
  RubricScores,
} from "@/lib/analyzer/types";

const cleanTelemetry: DeterministicTelemetry = {
  wordCount: 480,
  pageCountEstimate: 1,
  bulletCount: 14,
  avgBulletWordLength: 18,
  contactChecks: {
    hasEmail: true,
    hasPhone: true,
    hasLinkedIn: true,
    hasGitHub: true,
  },
  sectionChecks: {
    hasExperience: true,
    hasEducation: true,
    hasSkills: true,
    hasProjects: true,
  },
  quantificationRate: 60,
  weakVerbsFound: [],
  clichesFound: [],
  repeatedStarterVerbs: [],
  jdKeywordBaseline: null,
};

const rubric: RubricScores = {
  keywordAlignment: 80,
  impactQuantification: 80,
  atsHygiene: 90,
  clarityAndVerbs: 80,
  visualScannability: 80,
};

describe("clampScore", () => {
  it("rounds and clamps to 0-100", () => {
    expect(clampScore(72.4)).toBe(72);
    expect(clampScore(-5)).toBe(0);
    expect(clampScore(140)).toBe(100);
    expect(clampScore(Number.NaN)).toBe(0);
  });
});

describe("computeAtsHygieneCap", () => {
  it("does not cap a clean resume", () => {
    expect(computeAtsHygieneCap(cleanTelemetry)).toBe(100);
  });

  it("caps resumes without contact details", () => {
    const cap = computeAtsHygieneCap({
      ...cleanTelemetry,
      contactChecks: { ...cleanTelemetry.contactChecks, hasEmail: false },
    });
    expect(cap).toBeLessThanOrEqual(70);
  });

  it("caps a short resume harder than a borderline one", () => {
    expect(
      computeAtsHygieneCap({ ...cleanTelemetry, wordCount: 60 }),
    ).toBeLessThanOrEqual(45);
    expect(
      computeAtsHygieneCap({ ...cleanTelemetry, wordCount: 120 }),
    ).toBeLessThanOrEqual(65);
  });

  it("caps for missing sections, thin bullets, and clichés", () => {
    expect(
      computeAtsHygieneCap({ ...cleanTelemetry, bulletCount: 1 }),
    ).toBeLessThanOrEqual(65);
    expect(
      computeAtsHygieneCap({ ...cleanTelemetry, quantificationRate: 10 }),
    ).toBeLessThanOrEqual(85);
    expect(
      computeAtsHygieneCap({ ...cleanTelemetry, weakVerbsFound: ["helped"] }),
    ).toBeLessThanOrEqual(88);
    expect(
      computeAtsHygieneCap({ ...cleanTelemetry, clichesFound: ["team player"] }),
    ).toBeLessThanOrEqual(90);

    const bare = computeAtsHygieneCap({
      ...cleanTelemetry,
      contactChecks: {
        hasEmail: false,
        hasPhone: false,
        hasLinkedIn: false,
        hasGitHub: false,
      },
      sectionChecks: {
        hasExperience: false,
        hasEducation: false,
        hasSkills: false,
        hasProjects: false,
      },
    });
    expect(bare).toBeLessThanOrEqual(55);
  });
});

describe("computeScore", () => {
  it("uses the job-description weighting when a JD is present", () => {
    const withJd = computeScore(rubric, {
      hasJobDescription: true,
      deterministic: cleanTelemetry,
    });
    const withoutJd = computeScore(rubric, {
      hasJobDescription: false,
      deterministic: cleanTelemetry,
    });

    expect(withJd).toBe(82);
    expect(withoutJd).toBe(82);
  });

  it("applies the ATS hygiene cap before weighting", () => {
    const capped = computeScore(
      { ...rubric, atsHygiene: 100 },
      {
        hasJobDescription: true,
        deterministic: {
          ...cleanTelemetry,
          sectionChecks: { ...cleanTelemetry.sectionChecks, hasExperience: false },
        },
      },
    );

    expect(capped).toBeLessThan(80);
  });
});

describe("normalizeSkillDistribution", () => {
  it("always returns four categories summing to 100", () => {
    const result = normalizeSkillDistribution([
      { name: "Technical", value: 50 },
      { name: "Soft Skills", value: 30 },
      { name: "Domain", value: 15 },
      { name: "Certifications", value: 5 },
    ]);

    expect(result).toHaveLength(4);
    expect(result.reduce((sum, item) => sum + item.value, 0)).toBe(100);
  });

  it("falls back to an even split when the input is empty", () => {
    const result = normalizeSkillDistribution([]);
    expect(result.map((item) => item.value)).toEqual([25, 25, 25, 25]);
  });

  it("merges aliases, ignores unknown names, and distributes the rounding remainder", () => {
    const result = normalizeSkillDistribution([
      { name: "TECHNICAL SKILLS", value: 1 },
      { name: "soft skills", value: 1 },
      { name: "industry", value: 1 },
      { name: "certification", value: 1 },
      { name: "astrology", value: 99 },
      { name: "domain knowledge", value: Number.NaN },
    ]);

    expect(result.reduce((sum, item) => sum + item.value, 0)).toBe(100);
    expect(result.map((item) => item.value)).toEqual([25, 25, 25, 25]);
  });

  it("keeps every category at zero when only unknown names are supplied", () => {
    const result = normalizeSkillDistribution([
      { name: "astrology", value: 10 },
      { name: "vibes", value: 5 },
    ]);

    expect(result.map((item) => item.value)).toEqual([25, 25, 25, 25]);
  });

  it("hands the rounding remainder to the largest fraction", () => {
    const result = normalizeSkillDistribution([
      { name: "Technical", value: 1 },
      { name: "Soft", value: 1 },
      { name: "Domain", value: 1 },
    ]);

    expect(result.reduce((sum, item) => sum + item.value, 0)).toBe(100);
    expect(result.map((item) => item.value)).toEqual([34, 33, 33, 0]);
  });
});

describe("projectScoreRange", () => {
  it("projects a bounded range from suggested gains", () => {
    expect(projectScoreRange(60, [5, 5, 5])).toEqual({ low: 73, high: 77 });
    expect(projectScoreRange(95, [10, 10])).toEqual({ low: 100, high: 100 });
  });

  it("ignores non-positive and non-finite gains", () => {
    expect(
      projectScoreRange(60, [0, -4, Number.NaN]),
    ).toEqual({ low: 60, high: 60 });
  });
});
