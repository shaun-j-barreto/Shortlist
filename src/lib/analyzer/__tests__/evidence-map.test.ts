import { describe, expect, it } from "vitest";
import { buildEvidenceMap } from "@/lib/analyzer/evidence-map";
import type { StoredAnalysis } from "@/lib/analyzer/types";

function analysis(
  overrides: {
    matched?: string[];
    missingCritical?: string[];
    missingNiceToHave?: string[];
    skills?: { skill: string; evidenceScore: number; evidenceQuote: string }[];
    hasJd?: boolean;
  } = {},
): StoredAnalysis {
  const {
    matched = ["Go", "Postgres", "Kubernetes"],
    missingCritical = ["gRPC"],
    missingNiceToHave = ["Terraform"],
    hasJd = true,
    skills = [
      {
        skill: "Go",
        evidenceScore: 88,
        evidenceQuote:
          "Built a Go service that reconciles 4M merchant payouts nightly",
      },
      {
        skill: "Postgres",
        evidenceScore: 82,
        evidenceQuote: "Led the migration of the ledger from MySQL to Postgres",
      },
      {
        skill: "Mentorship",
        evidenceScore: 74,
        evidenceQuote: "Mentored 7 engineers; 3 were promoted within 18 months",
      },
    ],
  } = overrides;

  return {
    score: 82,
    meta: {
      role: "Senior Backend Engineer",
      experience: "8 years",
      domain: "fintech",
      targetCompany: "Stripe",
      hasJobDescription: hasJd,
      fileType: "pdf",
      analyzedAt: "2026-01-01T00:00:00.000Z",
      cached: false,
    },
    deterministic: {
      wordCount: 480,
      pageCountEstimate: 1,
      bulletCount: 12,
      avgBulletWordLength: 18,
      contactChecks: {
        hasEmail: true,
        hasPhone: true,
        hasLinkedIn: true,
        hasGitHub: false,
      },
      sectionChecks: {
        hasExperience: true,
        hasEducation: true,
        hasSkills: true,
        hasProjects: false,
      },
      quantificationRate: 55,
      weakVerbsFound: [],
      clichesFound: [],
      repeatedStarterVerbs: [],
      jdKeywordBaseline: null,
    },
    analysis: {
      rubricScores: {
        keywordAlignment: 80,
        impactQuantification: 75,
        atsHygiene: 88,
        clarityAndVerbs: 70,
        visualScannability: 85,
      },
      scoreJustification: "Strong backend evidence.",
      recruiterSixSecondSkim: {
        topSignals: ["Latency", "Payments", "Mentorship"],
        scanFriction: ["No summary", "Dense bullets", "No GitHub"],
        inferredLevel: "Senior",
      },
      skillsAnalysis: skills,
      skillDistribution: [
        { name: "Technical", value: 60 },
        { name: "Soft", value: 20 },
        { name: "Domain", value: 15 },
        { name: "Certifications", value: 5 },
      ],
      jdKeywordMatrix: hasJd
        ? {
            matched,
            missingCritical,
            missingNiceToHave,
            semanticMatches: [],
          }
        : null,
      strengths: [
        {
          title: "Measured impact",
          detail: "Latency is quantified.",
          quote: "cutting p95 write latency 42%",
        },
        {
          title: "Mentorship",
          detail: "Team scope is explicit.",
          quote: "Mentored 7 engineers",
        },
      ],
      missing: [
        {
          title: "No summary",
          detail: "Add a summary.",
          impact: "medium",
          estimatedGain: 4,
        },
        {
          title: "No gRPC",
          detail: "No RPC evidence.",
          impact: "high",
          estimatedGain: 6,
        },
      ],
      bulletRewrites: [
        {
          original: "Responsible for billing.",
          rewritten: "Owned billing, cutting latency [X%].",
          rationale: "Leads with ownership.",
        },
      ],
      atsChecklist: [{ item: "Email present", status: "pass" }],
      mockQuestions: [],
    },
  };
}

describe("buildEvidenceMap", () => {
  it("classifies requirements as proved, claimed, or missing", () => {
    const map = buildEvidenceMap(analysis());
    const status = Object.fromEntries(
      map.requirements.map((item) => [item.label, item.status]),
    );

    expect(status.Go).toBe("proved");
    expect(status.Postgres).toBe("proved");
    expect(status.Kubernetes).toBe("claimed");
    expect(status.gRPC).toBe("missing");
    expect(status.Terraform).toBe("missing");
  });

  it("links a proved requirement to the skill whose quote contains it", () => {
    const map = buildEvidenceMap(analysis());
    const go = map.requirements.find((item) => item.label === "Go");

    expect(go?.skillId).toBe("skill:go");
    expect(map.edges).toContainEqual({
      requirementId: "req:go",
      skillId: "skill:go",
    });
    expect(map.edges).toHaveLength(2);
  });

  it("treats a skill whose name is the requirement as proof", () => {
    const map = buildEvidenceMap(
      analysis({
        matched: ["Terraform"],
        missingCritical: [],
        missingNiceToHave: [],
        skills: [
          {
            skill: "Terraform",
            evidenceScore: 70,
            evidenceQuote: "Managed infrastructure as code for 300 hosts",
          },
        ],
      }),
    );

    expect(map.requirements[0]?.status).toBe("proved");
    expect(map.requirements[0]?.skillId).toBe("skill:terraform");
  });

  it("summarises coverage and names the strongest skill", () => {
    const map = buildEvidenceMap(analysis());

    expect(map.summary.requirementCount).toBe(5);
    expect(map.summary.provedCount).toBe(2);
    expect(map.summary.claimedCount).toBe(1);
    expect(map.summary.missingCount).toBe(2);
    expect(map.summary.coveragePercent).toBe(40);
    expect(map.summary.strongestSkill).toBe("Go");
  });

  it("orders proved first, then claimed, then missing", () => {
    const map = buildEvidenceMap(analysis());

    expect(map.requirements.map((item) => item.status)).toEqual([
      "proved",
      "proved",
      "claimed",
      "missing",
      "missing",
    ]);
  });

  it("counts a term once when it appears in both matched and missing", () => {
    const map = buildEvidenceMap(
      analysis({ missingCritical: ["Go", "gRPC"] }),
    );
    const goNodes = map.requirements.filter((item) => item.label === "Go");

    expect(goNodes).toHaveLength(1);
    expect(goNodes[0]?.status).toBe("proved");
  });

  it("is unavailable without a job description", () => {
    const map = buildEvidenceMap(analysis({ hasJd: false }));

    expect(map.available).toBe(false);
    expect(map.requirements).toEqual([]);
    expect(map.edges).toEqual([]);
    expect(map.summary.coveragePercent).toBe(0);
  });

  it("is deterministic for the same input", () => {
    expect(buildEvidenceMap(analysis())).toEqual(buildEvidenceMap(analysis()));
  });

  it("sorts skills by evidence score", () => {
    const map = buildEvidenceMap(analysis());

    expect(map.skills.map((item) => item.label)).toEqual([
      "Go",
      "Postgres",
      "Mentorship",
    ]);
  });
});
