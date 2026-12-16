import { describe, expect, it } from "vitest";
import { buildReportMarkdown, exportFileName } from "@/lib/export-markdown";
import type { HistoryEntry } from "@/lib/analyzer/types";

function entry(overrides: Partial<HistoryEntry["data"]["meta"]> = {}): HistoryEntry {
  return {
    id: "report-1",
    savedAt: "2026-01-02T00:00:00.000Z",
    label: "Senior Backend Engineer · Stripe",
    data: {
      score: 78,
      meta: {
        role: "Senior Backend Engineer",
        experience: "8 years",
        domain: "fintech",
        targetCompany: "Stripe",
        hasJobDescription: true,
        fileType: "pdf",
        analyzedAt: "2026-01-02T00:00:00.000Z",
        cached: false,
        ...overrides,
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
        scoreJustification: "Strong quantified work, thin summary.",
        recruiterSixSecondSkim: {
          topSignals: ["Latency wins", "Payments depth", "Mentorship"],
          scanFriction: ["No summary", "Dense bullets", "No GitHub"],
          inferredLevel: "Senior",
        },
        skillsAnalysis: [
          {
            skill: "Go",
            evidenceScore: 90,
            evidenceQuote: "Built a Go service",
          },
        ],
        skillDistribution: [
          { name: "Technical", value: 60 },
          { name: "Soft", value: 20 },
          { name: "Domain", value: 15 },
          { name: "Certifications", value: 5 },
        ],
        jdKeywordMatrix: null,
        strengths: [
          {
            title: "Measured impact",
            detail: "Latency is quantified.",
            quote: "cutting p95 write latency 42% — priya.raman@example.com",
          },
        ],
        missing: [
          {
            title: "No summary",
            detail: "Add two lines. Email priya.raman@example.com.",
            impact: "medium",
            estimatedGain: 4,
          },
        ],
        bulletRewrites: [
          {
            original: "Responsible for billing.",
            rewritten: "Owned billing, cutting latency [X%].",
            rationale: "Leads with ownership.",
          },
        ],
        atsChecklist: [
          { item: "Email present", status: "pass" },
          { item: "No summary", status: "warn", fix: "Add a summary." },
        ],
      },
    },
  };
}

describe("buildReportMarkdown", () => {
  it("includes the score, rubric, gaps, rewrites, and checklist", () => {
    const markdown = buildReportMarkdown(entry());

    expect(markdown).toContain("# Shortlist report — Senior Backend Engineer · Stripe");
    expect(markdown).toContain("**Score:** 78/100");
    expect(markdown).toContain("| Impact quantification | 75 |");
    expect(markdown).toContain("**No summary** (medium, +4 pts)");
    expect(markdown).toContain("Owned billing, cutting latency [X%].");
    expect(markdown).toContain("- [x] Email present");
    expect(markdown).toContain("- [ ] No summary — Add a summary.");
  });

  it("contains no email, phone, or file name", () => {
    const markdown = buildReportMarkdown(entry());

    expect(markdown).not.toContain("@example.com");
    expect(markdown).not.toMatch(/\d{3}[- ]\d{3}[- ]\d{4}/);
  });

  it("handles a report without a target company or job description", () => {
    const markdown = buildReportMarkdown(
      entry({ targetCompany: "", hasJobDescription: false }),
    );

    expect(markdown).toContain("# Shortlist report — Senior Backend Engineer\n");
    expect(markdown).toContain("**Job description:** no");
  });
});

describe("exportFileName", () => {
  it("slugs the role and always ends in .md", () => {
    expect(exportFileName(entry())).toBe(
      "shortlist-senior-backend-engineer.md",
    );
    expect(exportFileName(entry({ role: "!!!" }))).toBe("shortlist-report.md");
  });
});
