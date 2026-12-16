import { describe, expect, it } from "vitest";
import { containsIdentity, redactAnalysis, redactText } from "@/lib/redact";
import type { AnalysisPayload } from "@/lib/analyzer/types";

function payload(): AnalysisPayload {
  return {
    rubricScores: {
      keywordAlignment: 80,
      impactQuantification: 75,
      atsHygiene: 88,
      clarityAndVerbs: 70,
      visualScannability: 85,
    },
    scoreJustification: "Strong work. Reach priya.raman@example.com for context.",
    recruiterSixSecondSkim: {
      topSignals: [
        "Sandbox: see +1 415 555 0142",
        "Profile at linkedin.com/in/priyaraman",
        "Open source at github.com/priyaraman",
      ],
      scanFriction: ["Reach @priyaraman on GitHub", "No summary", "Dense bullets"],
      inferredLevel: "Senior",
    },
    skillsAnalysis: [
      {
        skill: "Go",
        evidenceScore: 90,
        evidenceQuote: "Built a Go service at github.com/priyaraman/ledger",
      },
    ],
    skillDistribution: [
      { name: "Technical", value: 60 },
      { name: "Soft", value: 20 },
      { name: "Domain", value: 15 },
      { name: "Certifications", value: 5 },
    ],
    jdKeywordMatrix: {
      matched: ["go"],
      missingCritical: ["rust"],
      missingNiceToHave: [],
      semanticMatches: [
        { jdTerm: "Go", resumeEvidence: "mw@example.com wrote Go here" },
      ],
    },
    strengths: [
      {
        title: "Measured impact",
        detail: "The migration is documented; email priya.raman@example.com.",
        quote: "cutting p95 write latency 42% — priya.raman@example.com",
      },
    ],
    missing: [
      {
        title: "No summary",
        detail: "Ask @priyaraman or call 415-555-0142.",
        impact: "medium",
        estimatedGain: 4,
      },
    ],
    bulletRewrites: [
      {
        original: "Responsible for billing. github.com/priyaraman/billing",
        rewritten: "Owned billing, cutting latency [X%]. linkedin.com/in/priyaraman",
        rationale: "Adds ownership and a profile: @priya.",
      },
    ],
    atsChecklist: [
      { item: "Email present", status: "pass" },
      {
        item: "Contact reachable at priya.raman@example.com",
        status: "warn",
        fix: "Use a professional address, not @priya.",
      },
    ],
  };
}

describe("redactText", () => {
  it("redacts emails, phones, profiles, and handles", () => {
    expect(redactText("mail me at a@b.co")).toBe("mail me at [redacted email]");
    expect(redactText("call +1 415 555 0142")).toBe("call [redacted phone]");
    expect(redactText("see linkedin.com/in/x")).toBe("see [redacted profile]");
    expect(redactText("reach @priya")).toBe("reach [redacted handle]");
  });

  it("leaves resume prose intact", () => {
    expect(redactText("cutting p95 latency 42% across 12M transactions")).toBe(
      "cutting p95 latency 42% across 12M transactions",
    );
  });
});

describe("redactAnalysis", () => {
  it("removes identity from every text field", () => {
    const redacted = redactAnalysis(payload());
    const serialized = JSON.stringify(redacted);

    expect(serialized).not.toContain("@example.com");
    expect(serialized).not.toContain("linkedin.com");
    expect(serialized).not.toContain("github.com");
    expect(serialized).not.toContain("415-555-0142");
    expect(containsIdentity(serialized)).toBe(false);
  });

  it("keeps scores, enums, and gains untouched", () => {
    const redacted = redactAnalysis(payload());

    expect(redacted.rubricScores.impactQuantification).toBe(75);
    expect(redacted.atsChecklist[0]).toEqual({
      item: "Email present",
      status: "pass",
    });
    expect(redacted.missing[0]?.estimatedGain).toBe(4);
    expect(redacted.skillDistribution).toEqual(payload().skillDistribution);
  });

  it("does not mutate the original payload", () => {
    const original = payload();
    redactAnalysis(original);

    expect(original.strengths[0]?.quote).toContain("@example.com");
  });
});

describe("containsIdentity", () => {
  it("is stable across repeated calls", () => {
    const text = "priya.raman@example.com";
    expect(containsIdentity(text)).toBe(true);
    expect(containsIdentity(text)).toBe(true);
    expect(containsIdentity(text)).toBe(true);
  });

  it("returns false for a redacted report", () => {
    expect(containsIdentity(JSON.stringify(redactAnalysis(payload())))).toBe(
      false,
    );
  });
});
