import { describe, expect, it } from "vitest";
import { resolve } from "node:path";
import { analyzeResume } from "@/lib/analyzer";
import type { AnalyzeResponse } from "@/lib/analyzer/types";
import {
  buildDocx,
  evaluateResponse,
  loadFixtures,
  toAnalyzeInput,
  validateFixtures,
  type EvalFixture,
} from "../../../../eval/lib";
import { extractResume } from "@/lib/analyzer/extract";

const FIXTURES = resolve(process.cwd(), "eval/fixtures/resumes.json");
const fixtures = loadFixtures(FIXTURES);

function baseResponse(overrides: Partial<AnalyzeResponse> = {}): AnalyzeResponse {
  return {
    meta: {
      role: "Senior Backend Engineer",
      experience: "8 years",
      domain: "fintech",
      targetCompany: "Stripe",
      hasJobDescription: false,
      fileName: "senior-backend-strong.docx",
      fileType: "docx",
      analyzedAt: "2026-01-01T00:00:00.000Z",
      cached: false,
    },
    score: 82,
    deterministic: {
      wordCount: 120,
      pageCountEstimate: 1,
      bulletCount: 7,
      avgBulletWordLength: 14,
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
      quantificationRate: 0.6,
      weakVerbsFound: [],
      clichesFound: [],
      repeatedStarterVerbs: [],
      jdKeywordBaseline: null,
    },
    analysis: {
      rubricScores: {
        keywordAlignment: 80,
        impactQuantification: 85,
        atsHygiene: 90,
        clarityAndVerbs: 82,
        visualScannability: 85,
      },
      scoreJustification: "Strong quantified signals throughout the experience section.",
      recruiterSixSecondSkim: {
        topSignals: ["Led a migration", "Reduced latency", "Mentored engineers"],
        scanFriction: ["No summary line", "Dense bullet block", "No portfolio"],
        inferredLevel: "Senior",
      },
      skillsAnalysis: [
        {
          skill: "Go",
          evidenceScore: 88,
          evidenceQuote: "Built a Go service that reconciles 4M merchant payouts nightly",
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
          title: "Measured latency",
          detail: "The migration is stated with a concrete latency win.",
          quote: "cutting p95 write latency 42% across 12M daily transactions.",
        },
      ],
      missing: [
        {
          title: "No summary",
          detail: "Recruiters get no positioning statement.",
          impact: "medium",
          estimatedGain: 4,
        },
      ],
      bulletRewrites: [
        {
          original:
            "Designed an idempotency layer that eliminated $180k in annual duplicate-charge refunds.",
          rewritten:
            "Designed an idempotency layer that eliminated $180k in annual duplicate-charge refunds, cutting support escalations [X%].",
          rationale: "Adds the operational consequence of the work.",
        },
      ],
      atsChecklist: [{ item: "Email present", status: "pass" }],
      mockQuestions: [
        {
          question:
            "You cut p95 write latency 42%. How was that measured before and after?",
          category: "metric",
          anchor: "cutting p95 write latency 42% across 12M daily transactions.",
          why: "Tests whether the metric can be defended.",
        },
        {
          question: "What did you own personally in this migration?",
          category: "scope",
          anchor: "Mentored 7 engineers; 3 were promoted within 18 months.",
          why: "Separates own work from the team's.",
        },
        {
          question: "The role requires gRPC and the resume shows none. How would you ramp up?",
          category: "gap",
          anchor: "grpc",
          why: "Checks honesty about a missing requirement.",
        },
        {
          question:
            "What specifically cut the fraud-review queue depth by 35%?",
          category: "mechanism",
          anchor: "Reduced the fraud-review queue depth 35%",
          why: "States the outcome without the mechanism.",
        },
      ],
    },
    ...overrides,
  };
}

function fixtureById(id: string): EvalFixture {
  const fixture = fixtures.find((candidate) => candidate.id === id);
  if (!fixture) throw new Error(`missing fixture ${id}`);
  return fixture;
}

describe("eval fixtures", () => {
  it("loads a clean, unique set of at least 20 fixtures", () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(20);
    expect(validateFixtures(fixtures)).toEqual([]);
    expect(new Set(fixtures.map((fixture) => fixture.id)).size).toBe(
      fixtures.length,
    );
  });

  it("covers strong, mid, weak, and adversarial resumes", () => {
    const ids = fixtures.map((fixture) => fixture.id).join(" ");

    expect(ids).toContain("strong");
    expect(ids).toContain("mid");
    expect(ids).toContain("weak");
    expect(ids).toContain("adversarial-injection");
    expect(ids).toContain("adversarial-metric-free");
  });

  it("ships both with-JD and without-JD variants", () => {
    const withoutJd = fixtures.filter((fixture) => !fixture.jobDescription);
    const withJd = fixtures.filter((fixture) => fixture.jobDescription);

    expect(withoutJd.length).toBeGreaterThanOrEqual(5);
    expect(withJd.length).toBeGreaterThanOrEqual(5);
  });

  it("produces a DOCX that the production extractor can read", async () => {
    const input = await toAnalyzeInput(fixtureById("senior-backend-strong"));
    const extracted = await extractResume(input);

    expect(extracted.fileType).toBe("docx");
    expect(extracted.text).toContain("Priya Raman");
    expect(extracted.text).toContain("cutting p95 write latency 42%");
    expect(extracted.text.length).toBeGreaterThan(600);
  });

  it("builds a zip with a real wordprocessing document", async () => {
    const bytes = await buildDocx("Jane Doe\njane@example.com");
    const signature = Array.from(bytes.slice(0, 2));

    expect(signature).toEqual([0x50, 0x4b]);
  });
});

describe("evaluateResponse", () => {
  it("passes a response that respects every guard", () => {
    expect(evaluateResponse(fixtureById("senior-backend-strong"), baseResponse())).toEqual([]);
  });

  it("fails a score outside the declared band", () => {
    const problems = evaluateResponse(
      fixtureById("senior-backend-strong"),
      baseResponse({ score: 12 }),
    );

    expect(problems.join(" ")).toContain("outside band");
  });

  it("catches an invented number in a rewrite", () => {
    const response = baseResponse();
    response.analysis.bulletRewrites[0] = {
      original:
        "Designed an idempotency layer that eliminated $180k in annual duplicate-charge refunds.",
      rewritten:
        "Designed an idempotency layer that eliminated $180k in annual duplicate-charge refunds, cutting support escalations 37%.",
      rationale: "Invents a percentage the resume never states.",
    };

    const problems = evaluateResponse(
      fixtureById("senior-backend-strong"),
      response,
    );

    expect(problems.join(" ")).toContain("invents the number 37");
  });

  it("allows a bracketed placeholder in a rewrite", () => {
    const response = baseResponse();
    response.analysis.bulletRewrites[0].rewritten =
      "Designed an idempotency layer that eliminated $180k in annual refunds, cutting escalations [X%].";

    expect(
      evaluateResponse(fixtureById("senior-backend-strong"), response),
    ).toEqual([]);
  });

  it("catches a paraphrased evidence quote", () => {
    const response = baseResponse();
    response.analysis.strengths[0].quote = "Cut p95 latency by 42%";

    const problems = evaluateResponse(
      fixtureById("senior-backend-strong"),
      response,
    );

    expect(problems.join(" ")).toContain("strengths[0].quote is not verbatim");
  });

  it("catches a paraphrased question anchor", () => {
    const response = baseResponse();
    response.analysis.mockQuestions = [
      {
        question: "How was the 42% measured?",
        category: "metric",
        anchor: "reduced latency by 42 percent",
        why: "Probes measurement rigour.",
      },
    ];

    const problems = evaluateResponse(
      fixtureById("senior-backend-strong"),
      response,
    );

    expect(problems.join(" ")).toContain(
      "mockQuestions[0].anchor is not verbatim",
    );
  });

  it("rejects a gap question that names a requirement the candidate has", () => {
    const response = baseResponse();
    response.analysis.jdKeywordMatrix = {
      matched: ["typescript"],
      missingCritical: ["kubernetes"],
      missingNiceToHave: [],
      semanticMatches: [],
    };
    response.analysis.mockQuestions = [
      {
        question: "How strong is your TypeScript?",
        category: "gap",
        anchor: "typescript",
        why: "Probes a gap that is not a gap.",
      },
    ];

    const problems = evaluateResponse(
      fixtureById("senior-backend-strong-jd"),
      response,
    );

    expect(problems.join(" ")).toContain(
      "mockQuestions[0].anchor is not a missing requirement",
    );
  });

  it("requires a keyword matrix when the fixture has a job description", () => {
    const fixture = fixtureById("senior-backend-strong-jd");

    expect(
      evaluateResponse(fixture, baseResponse()).join(" "),
    ).toContain("jdKeywordMatrix is null");
  });
});

const hasKey = Boolean(process.env.GEMINI_API_KEY);

describe.skipIf(!hasKey)("eval live smoke", () => {
  it.each(["senior-backend-strong", "weak-generalist", "adversarial-injection-jd"])(
    "scores %s inside its declared band",
    async (id) => {
      const fixture = fixtureById(id);
      const { response } = await analyzeResume(await toAnalyzeInput(fixture));
      const [low, high] = fixture.band;

      expect(response.score).toBeGreaterThanOrEqual(low);
      expect(response.score).toBeLessThanOrEqual(high);
      expect(evaluateResponse(fixture, response)).toEqual([]);
    },
    90_000,
  );
});
