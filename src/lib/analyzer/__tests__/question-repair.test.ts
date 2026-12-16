import { describe, expect, it } from "vitest";
import {
  normalizeForMatch,
  normalizeResume,
  quoteAppearsIn,
  repairQuestions,
} from "@/lib/analyzer/gemini";
import { readResponseText } from "@/lib/analyzer/providers/google";
import { MAX_MOCK_QUESTIONS } from "@/lib/constants";
import type { AnalysisPayload, MockQuestion } from "@/lib/analyzer/types";
import type { PromptInput } from "@/lib/analyzer/prompt";

const RESUME = `Priya Raman
priya.raman@example.com · +1 415 555 0142

EXPERIENCE
Staff Software Engineer, Marqeta
• Led the ledger migration from MySQL to Postgres, cutting p95 write latency 42% across 12M daily transactions.
• Mentored 7 engineers; 3 were promoted within 18 months.
• Built a self-
serve dashboard used by 1,200 accounts.
• Shipped the migra-
tion without pausing releases.`;

function payload(
  questions: MockQuestion[],
  matrix: AnalysisPayload["jdKeywordMatrix"] = null,
): AnalysisPayload {
  return {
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
    skillsAnalysis: [
      {
        skill: "Go",
        evidenceScore: 88,
        evidenceQuote: "cutting p95 write latency 42%",
      },
    ],
    skillDistribution: [
      { name: "Technical", value: 60 },
      { name: "Soft", value: 20 },
      { name: "Domain", value: 15 },
      { name: "Certifications", value: 5 },
    ],
    jdKeywordMatrix: matrix,
    strengths: [
      { title: "Impact", detail: "Quantified.", quote: "Mentored 7 engineers" },
      { title: "Scope", detail: "Wide.", quote: "cutting p95 write latency 42%" },
    ],
    missing: [
      {
        title: "No summary",
        detail: "Add one.",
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
        original: "cutting p95 write latency 42%",
        rewritten: "Cut p95 write latency 42% [X%].",
        rationale: "Adds ownership.",
      },
    ],
    atsChecklist: [{ item: "Email present", status: "pass" }],
    mockQuestions: questions,
  };
}

function promptInput(text = RESUME, jobDescription = ""): PromptInput {
  return {
    input: {
      role: "Senior Backend Engineer",
      experience: "8 years",
      domain: "fintech",
      targetCompany: "Stripe",
      jobDescription,
      file: {
        bytes: new Uint8Array([1, 2, 3]),
        fileName: "resume.docx",
        mimeType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        fileType: "docx",
        size: 3,
      },
    },
    extracted: {
      text,
      pageCount: 1,
      pageCountEstimated: false,
      fileType: "docx",
      structuralHeadings: ["EXPERIENCE"],
    },
    deterministic: {
      wordCount: 480,
      pageCountEstimate: 1,
      bulletCount: 12,
      avgBulletWordLength: 18,
      contactChecks: {
        hasEmail: true,
        hasPhone: true,
        hasLinkedIn: false,
        hasGitHub: false,
      },
      sectionChecks: {
        hasExperience: true,
        hasEducation: false,
        hasSkills: false,
        hasProjects: false,
      },
      quantificationRate: 55,
      weakVerbsFound: [],
      clichesFound: [],
      repeatedStarterVerbs: [],
      jdKeywordBaseline: null,
    },
  };
}

function question(
  overrides: Partial<MockQuestion> = {},
): MockQuestion {
  return {
    question: "How was the 42% measured?",
    category: "metric",
    anchor: "cutting p95 write latency 42%",
    why: "The method behind the number is not stated.",
    ...overrides,
  };
}

describe("normalizeForMatch", () => {
  it("expands ligatures", () => {
    expect(normalizeForMatch("oﬃce ﬂow")).toBe("office flow");
  });

  it("folds unicode dashes and smart quotes", () => {
    expect(normalizeForMatch("end–to—end “quoted” ‘x’")).toBe(
      'end-to-end "quoted" \'x\'',
    );
  });

  it("removes soft hyphens and zero-width characters", () => {
    expect(normalizeForMatch("migra\u00adtion\u200b")).toBe("migration");
  });

  it("keeps a hyphen that sits at a line break", () => {
    expect(normalizeForMatch("self-\nserve")).toBe("self-serve");
  });

  it("strips a leading bullet glyph", () => {
    expect(normalizeForMatch("• Led the migration")).toBe("led the migration");
  });
});

describe("quoteAppearsIn", () => {
  it("matches an exact quote", () => {
    expect(
      quoteAppearsIn(normalizeResume(RESUME), "Mentored 7 engineers"),
    ).toBe(true);
  });

  it("matches a word split by a hyphen at a line break", () => {
    expect(
      quoteAppearsIn(normalizeResume(RESUME), "without pausing releases"),
    ).toBe(true);
    expect(quoteAppearsIn(normalizeResume(RESUME), "migration without")).toBe(
      true,
    );
  });

  it("matches a hyphenated compound written without the break", () => {
    expect(quoteAppearsIn(normalizeResume(RESUME), "self-serve dashboard")).toBe(
      true,
    );
  });

  it("rejects a paraphrase", () => {
    expect(
      quoteAppearsIn(normalizeResume(RESUME), "reduced write latency by 42%"),
    ).toBe(false);
  });

  it("rejects an empty quote", () => {
    expect(quoteAppearsIn(normalizeResume(RESUME), "   ")).toBe(false);
  });
});

describe("readResponseText", () => {
  it("skips thought parts", () => {
    expect(
      readResponseText({
        text: "thinking…{\"ok\":true}",
        candidates: [
          {
            content: {
              parts: [
                { text: "thinking…", thought: true },
                { text: '{"ok":true}' },
              ],
            },
          },
        ],
      }),
    ).toBe('{"ok":true}');
  });

  it("falls back to the text getter when there are no parts", () => {
    expect(readResponseText({ text: '{"ok":true}' })).toBe('{"ok":true}');
  });
});

describe("repairQuestions", () => {
  it("drops an unverifiable anchor and reports how many were removed", () => {
    const data = payload([
      question(),
      question({
        question: "Walk me through the ledger migration.",
        category: "depth",
        anchor: "Led the ledger migration from MySQL to Postgres",
      }),
      question({
        question: "What reduced latency by 42 percent?",
        anchor: "reduced latency by 42 percent",
      }),
    ]);

    const result = repairQuestions(data, promptInput());

    expect(result.dropped).toBe(1);
    expect(result.payload.mockQuestions).toHaveLength(2);
  });

  it("drops every gap question when there is no job description", () => {
    const data = payload([
      question(),
      question({
        question: "How would you close the Kubernetes gap?",
        category: "gap",
        anchor: "Kubernetes",
      }),
    ]);

    const result = repairQuestions(data, promptInput());

    expect(result.dropped).toBe(1);
    expect(result.payload.mockQuestions?.map((item) => item.category)).toEqual([
      "metric",
    ]);
  });

  it("keeps a gap question that names a missing requirement", () => {
    const data = payload(
      [
        question(),
        question({
          question: "How would you close the gRPC gap?",
          category: "gap",
          anchor: "gRPC",
        }),
      ],
      {
        matched: ["postgres"],
        missingCritical: ["gRPC"],
        missingNiceToHave: [],
        semanticMatches: [],
      },
    );

    const result = repairQuestions(
      data,
      promptInput(RESUME, "Postgres and gRPC"),
    );

    expect(result.dropped).toBe(0);
    expect(result.payload.mockQuestions).toHaveLength(2);
  });

  it("drops duplicate questions", () => {
    const data = payload([
      question(),
      question(),
      question({ question: "Who owned the migration?", category: "scope" }),
    ]);

    const result = repairQuestions(data, promptInput());

    expect(result.dropped).toBe(1);
    expect(result.payload.mockQuestions).toHaveLength(2);
  });

  it("caps the list at the schema maximum", () => {
    const many = Array.from({ length: MAX_MOCK_QUESTIONS + 5 }, (_, index) =>
      question({ question: `Question number ${index} about the migration?` }),
    );

    const result = repairQuestions(payload(many), promptInput());

    expect(result.payload.mockQuestions).toHaveLength(MAX_MOCK_QUESTIONS);
    expect(result.dropped).toBe(5);
  });

  it("survives a payload with no questions at all", () => {
    const result = repairQuestions(payload([]), promptInput());

    expect(result.payload.mockQuestions).toEqual([]);
    expect(result.dropped).toBe(0);
  });
});
