import { describe, expect, it } from "vitest";
import {
  computeContactChecks,
  computeDeterministic,
  computeJdKeywordBaseline,
  computeQuantificationRate,
  computeSectionChecks,
  countWords,
  extractBullets,
  findCliches,
  findRepeatedStarterVerbs,
  findWeakVerbs,
} from "@/lib/analyzer/deterministic";

const resume = `Jordan Lee
jordan.lee@example.com · +1 415 555 0134
linkedin.com/in/jordanlee · github.com/jordanlee

EXPERIENCE
Senior Software Engineer, Northwind
• Led migration of the billing platform to TypeScript services, cutting p95 latency 38% for 2.4M users.
• Mentored 6 engineers across 3 teams and reduced escaped defects 27%.
• Responsible for the billing dashboard.
• Worked on the billing dashboard with product and design.

EDUCATION
BSc Computer Science, UC Berkeley

SKILLS
TypeScript, Node.js, React, PostgreSQL, AWS`;

describe("deterministic telemetry", () => {
  it("detects contact channels and missing GitHub", () => {
    expect(computeContactChecks(resume)).toEqual({
      hasEmail: true,
      hasPhone: true,
      hasLinkedIn: true,
      hasGitHub: true,
    });

    expect(
      computeContactChecks("jordan.lee@example.com · +1 415 555 0134"),
    ).toEqual({
      hasEmail: true,
      hasPhone: true,
      hasLinkedIn: false,
      hasGitHub: false,
    });
  });

  it("detects standard section headings", () => {
    expect(computeSectionChecks(resume)).toEqual({
      hasExperience: true,
      hasEducation: true,
      hasSkills: true,
      hasProjects: false,
    });
  });

  it("extracts explicit bullets and computes quantification", () => {
    const bullets = extractBullets(resume);
    expect(bullets).toHaveLength(4);
    expect(bullets[0]).toContain("p95 latency 38%");
    expect(computeQuantificationRate(bullets)).toBe(50);
    expect(computeQuantificationRate([])).toBe(0);
  });

  it("flags weak verbs, clichés, and repeated starters", () => {
    const text = `${resume}\nWe are a team player.`;
    expect(findWeakVerbs(text)).toEqual(["responsible for", "worked on"]);
    expect(findCliches(text)).toEqual(["team player"]);

    expect(
      findRepeatedStarterVerbs([
        "Led migration",
        "Led reviews",
        "Led hiring",
        "Built tooling",
      ]),
    ).toEqual([{ verb: "led", count: 3 }]);
  });

  it("computes JD token overlap on a 0 to 100 scale", () => {
    const baseline = computeJdKeywordBaseline(
      resume,
      "TypeScript Node.js Kubernetes GraphQL OpenTelemetry",
    );

    expect(baseline).not.toBeNull();
    expect(baseline?.tokens).toContain("typescript");
    expect(baseline?.missingTokens).toContain("kubernetes");
    expect(baseline?.coverage).toBeGreaterThan(0);
    expect(baseline?.coverage).toBeLessThanOrEqual(100);
    expect(computeJdKeywordBaseline(resume, "  ")).toBeNull();
  });

  it("returns an empty baseline when the JD has no usable tokens", () => {
    const baseline = computeJdKeywordBaseline(resume, "the and with for");

    expect(baseline).toEqual({
      tokens: [],
      matchedTokens: [],
      missingTokens: [],
      overlapCount: 0,
      coverage: 0,
    });
  });

  it("falls back to sentences when a resume has no bullet glyphs", () => {
    const prose =
      "I led a platform migration that cut billing latency for every customer. I mentored six engineers across three teams and reduced escaped defects by a quarter. I owned the payments roadmap and shipped twelve features in one year.";

    const bullets = extractBullets(prose);

    expect(bullets.length).toBeGreaterThanOrEqual(3);
    expect(bullets[0]).toContain("led a platform migration");
  });

  it("uses line-per-achievement resumes without bullet glyphs", () => {
    const lines = [
      "Led the billing migration and cut latency across the platform.",
      "Mentored six engineers and reduced escaped defects by a quarter.",
      "Owned the payments roadmap and shipped twelve features this year.",
    ].join("\n");

    const bullets = extractBullets(lines);

    expect(bullets).toHaveLength(3);
    expect(bullets[1]).toContain("Mentored six engineers");
  });

  it("counts words with an empty input guard", () => {
    expect(countWords("  ")).toBe(0);
    expect(countWords("one two three")).toBe(3);
  });

  it("assembles the full telemetry payload", () => {
    const telemetry = computeDeterministic({
      text: resume,
      pageCount: 1,
      jobDescription: "",
    });

    expect(telemetry.bulletCount).toBe(4);
    expect(telemetry.quantificationRate).toBe(50);
    expect(telemetry.jdKeywordBaseline).toBeNull();
    expect(telemetry.pageCountEstimate).toBe(1);
    expect(telemetry.weakVerbsFound).toContain("responsible for");
  });
});

describe("quantification detection", () => {
  const rate = (bullet: string) => computeQuantificationRate([bullet]);

  it("counts percentages, currency, and unit-backed numbers", () => {
    expect(rate("Cut p95 latency 38% across the platform.")).toBe(100);
    expect(rate("Saved $40k annually on infrastructure.")).toBe(100);
    expect(rate("Served 2,000 users in the first quarter.")).toBe(100);
    expect(rate("Reduced build time to 90 seconds.")).toBe(100);
    expect(rate("Mentored 6 engineers across 3 teams.")).toBe(100);
  });

  it("ignores years, versions, and bare digits", () => {
    expect(rate("Migrated the billing platform in 2023.")).toBe(0);
    expect(rate("Upgraded the frontend to React 18.")).toBe(0);
    expect(rate("Shipped release v2.4 to production.")).toBe(0);
    expect(rate("Rewrote the onboarding flow for clarity.")).toBe(0);
  });

  it("does not let a year in a date range inflate the rate", () => {
    const bullets = [
      "Engineer at Northwind, 2021 - 2024.",
      "Improved checkout conversion 12%.",
    ];

    expect(computeQuantificationRate(bullets)).toBe(50);
  });
});
