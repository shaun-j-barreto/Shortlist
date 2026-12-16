import { beforeEach, describe, expect, it, vi } from "vitest";
import { generateAnalysis } from "@/lib/analyzer/gemini";
import { AnalysisFailedError } from "@/lib/analyzer/errors";
import { computeDeterministic } from "@/lib/analyzer/deterministic";
import type { PromptInput } from "@/lib/analyzer/prompt";
import type { AnalysisPayload } from "@/lib/analyzer/types";

const RESUME = `Jordan Lee
jordan.lee@example.com · +1 415 555 0134
linkedin.com/in/jordanlee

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

const mocks = vi.hoisted(() => ({ generateContent: vi.fn() }));

vi.mock("@google/genai", () => {
  class GoogleGenAI {
    models = { generateContent: mocks.generateContent };
  }

  return { GoogleGenAI };
});

function makePayload(
  overrides: Partial<AnalysisPayload> = {},
): AnalysisPayload {
  return {
    rubricScores: {
      keywordAlignment: 70,
      impactQuantification: 65,
      atsHygiene: 80,
      clarityAndVerbs: 72,
      visualScannability: 75,
    },
    scoreJustification: "A solid mid-level resume with measurable outcomes.",
    recruiterSixSecondSkim: {
      topSignals: ["Clear title", "Quantified outcomes", "Modern stack"],
      scanFriction: ["Weak verbs", "No summary", "Dense bullets"],
      inferredLevel: "Senior",
    },
    skillsAnalysis: [
      {
        skill: "TypeScript",
        evidenceScore: 86,
        evidenceQuote: "TypeScript, Node.js, React, PostgreSQL, AWS",
      },
      {
        skill: "Latency work",
        evidenceScore: 82,
        evidenceQuote:
          "cutting p95 latency 38% for 2.4M users.",
      },
      {
        skill: "Mentorship",
        evidenceScore: 74,
        evidenceQuote: "Mentored 6 engineers across 3 teams",
      },
      {
        skill: "Defect reduction",
        evidenceScore: 71,
        evidenceQuote: "reduced escaped defects 27%.",
      },
      {
        skill: "Billing systems",
        evidenceScore: 68,
        evidenceQuote: "Led migration of the billing platform",
      },
    ],
    skillDistribution: [
      { name: "Technical", value: 55 },
      { name: "Soft", value: 20 },
      { name: "Domain", value: 15 },
      { name: "Certifications", value: 10 },
    ],
    jdKeywordMatrix: null,
    strengths: [
      {
        title: "Measured impact",
        detail: "Latency work is quantified against a real user base.",
        quote: "cutting p95 latency 38% for 2.4M users.",
      },
      {
        title: "Mentorship",
        detail: "Team scope is stated explicitly.",
        quote: "Mentored 6 engineers across 3 teams",
      },
    ],
    missing: [
      {
        title: "No summary",
        detail: "Recruiters get no two-line positioning statement.",
        impact: "medium",
        estimatedGain: 5,
      },
      {
        title: "Weak verbs",
        detail: "Two bullets open with passive phrasing.",
        impact: "high",
        estimatedGain: 8,
      },
    ],
    bulletRewrites: [
      {
        original: "Responsible for the billing dashboard.",
        rewritten:
          "Owned the billing dashboard, cutting report latency by [X%].",
        rationale: "Leads with ownership instead of duty.",
      },
      {
        original: "Worked on the billing dashboard with product and design.",
        rewritten:
          "Partnered with product and design to ship the billing dashboard to [N] customers.",
        rationale: "Names the collaboration and the scope.",
      },
      {
        original:
          "Mentored 6 engineers across 3 teams and reduced escaped defects 27%.",
        rewritten:
          "Mentored 6 engineers across 3 teams, reducing escaped defects 27% through structured reviews.",
        rationale: "Adds the mechanism behind the metric.",
      },
    ],
    atsChecklist: [
      { item: "Email present", status: "pass" },
      { item: "Phone present", status: "pass" },
      { item: "No summary", status: "warn", fix: "Add a 2-line summary." },
      {
        item: "Weak verbs",
        status: "fail",
        fix: "Replace 'responsible for'.",
      },
    ],
    ...overrides,
  };
}

function makePromptInput(
  overrides: { jobDescription?: string } = {},
): PromptInput {
  const jobDescription = overrides.jobDescription ?? "";

  return {
    input: {
      role: "Senior Software Engineer",
      experience: "7 years",
      domain: "SaaS",
      targetCompany: "Linear",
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
      text: RESUME,
      pageCount: 1,
      pageCountEstimated: false,
      fileType: "docx",
      structuralHeadings: ["EXPERIENCE", "EDUCATION", "SKILLS"],
    },
    deterministic: computeDeterministic({
      text: RESUME,
      pageCount: 1,
      jobDescription,
    }),
  };
}

function respondWith(text: string): void {
  mocks.generateContent.mockResolvedValueOnce({
    text,
    usageMetadata: { promptTokenCount: 1_200, candidatesTokenCount: 640 },
  });
}

beforeEach(() => {
  mocks.generateContent.mockReset();
});

describe("generateAnalysis", () => {
  it("returns a sanitized payload and the model telemetry", async () => {
    respondWith(JSON.stringify(makePayload()));

    const result = await generateAnalysis(makePromptInput());

    expect(mocks.generateContent).toHaveBeenCalledTimes(1);
    expect(result.attempts).toBe(1);
    expect(result.inputTokens).toBe(1_200);
    expect(result.outputTokens).toBe(640);
    expect(result.payload.strengths).toHaveLength(2);
    expect(result.payload.skillDistribution).toHaveLength(4);
  });

  it("accepts fenced JSON", async () => {
    respondWith("```json\n" + JSON.stringify(makePayload()) + "\n```");

    const result = await generateAnalysis(makePromptInput());

    expect(result.payload.scoreJustification).toContain("solid mid-level");
  });

  it("strips Markdown from prose fields", async () => {
    respondWith(
      JSON.stringify(
        makePayload({
          scoreJustification:
            "**Strong** evidence with `typescript` depth.",
        }),
      ),
    );

    const result = await generateAnalysis(makePromptInput());

    expect(result.payload.scoreJustification).toBe(
      "Strong evidence with typescript depth.",
    );
  });

  it("rejects a rewrite that invents a number and repairs it on retry", async () => {
    const invalid = makePayload();
    invalid.bulletRewrites[0] = {
      original: "Responsible for the billing dashboard.",
      rewritten: "Owned the billing dashboard, cutting report latency 42%.",
      rationale: "Adds a metric that the resume does not contain.",
    };

    respondWith(JSON.stringify(invalid));
    respondWith(JSON.stringify(makePayload()));

    const result = await generateAnalysis(makePromptInput());

    expect(mocks.generateContent).toHaveBeenCalledTimes(2);
    expect(result.attempts).toBe(2);

    const secondCall = mocks.generateContent.mock.calls[1]?.[0] as {
      contents: { text?: string }[];
    };
    const correction = secondCall.contents.at(-1)?.text ?? "";
    expect(correction).toContain("bulletRewrites");
    expect(correction).toContain("42");
  });

  it("rejects a paraphrased quote", async () => {
    const invalid = makePayload();
    invalid.strengths[0] = {
      title: "Measured impact",
      detail: "Paraphrased evidence.",
      quote: "Cut p95 latency by 38%",
    };

    respondWith(JSON.stringify(invalid));
    respondWith(JSON.stringify(makePayload()));

    await generateAnalysis(makePromptInput());

    expect(mocks.generateContent).toHaveBeenCalledTimes(2);
  });

  it("rejects an invented number hidden inside a placeholder", async () => {
    const invalid = makePayload();
    invalid.bulletRewrites[0] = {
      original: "Responsible for the billing dashboard.",
      rewritten: "Owned the billing dashboard, cutting report latency by [37%].",
      rationale: "Number smuggled into a placeholder.",
    };

    respondWith(JSON.stringify(invalid));
    respondWith(JSON.stringify(makePayload()));

    await generateAnalysis(makePromptInput());

    const secondCall = mocks.generateContent.mock.calls[1]?.[0] as {
      contents: { text?: string }[];
    };
    expect(secondCall.contents.at(-1)?.text ?? "").toContain("placeholder");
  });

  it("requires the keyword matrix when a job description is supplied", async () => {
    respondWith(JSON.stringify(makePayload({ jdKeywordMatrix: null })));
    respondWith(
      JSON.stringify(
        makePayload({
          jdKeywordMatrix: {
            matched: ["typescript"],
            missingCritical: ["kubernetes"],
            missingNiceToHave: ["graphql"],
            semanticMatches: [
              { jdTerm: "typescript", resumeEvidence: "TypeScript" },
            ],
          },
        }),
      ),
    );

    const result = await generateAnalysis(
      makePromptInput({ jobDescription: "TypeScript, Kubernetes, GraphQL" }),
    );

    const secondCall = mocks.generateContent.mock.calls[1]?.[0] as {
      contents: { text?: string }[];
    };
    expect(secondCall.contents.at(-1)?.text ?? "").toContain("jdKeywordMatrix");
    expect(result.payload.jdKeywordMatrix?.missingCritical).toEqual([
      "kubernetes",
    ]);
  });

  it("retries once after an empty response", async () => {
    respondWith("");
    respondWith(JSON.stringify(makePayload()));

    const result = await generateAnalysis(makePromptInput());

    expect(mocks.generateContent).toHaveBeenCalledTimes(2);
    expect(result.attempts).toBe(2);
  });

  it("fails after two invalid responses", async () => {
    respondWith("not json");
    respondWith("{ also not json");

    await expect(generateAnalysis(makePromptInput())).rejects.toBeInstanceOf(
      AnalysisFailedError,
    );
    expect(mocks.generateContent).toHaveBeenCalledTimes(2);
  });

  it("fails when the request itself throws twice", async () => {
    mocks.generateContent.mockRejectedValueOnce(new Error("network"));
    mocks.generateContent.mockRejectedValueOnce(new Error("network"));

    await expect(generateAnalysis(makePromptInput())).rejects.toBeInstanceOf(
      AnalysisFailedError,
    );
  });

  it("passes an abort signal on every attempt", async () => {
    respondWith(JSON.stringify(makePayload()));

    await generateAnalysis(makePromptInput());

    const call = mocks.generateContent.mock.calls[0]?.[0] as {
      config?: { abortSignal?: unknown };
    };
    expect(call.config?.abortSignal).toBeInstanceOf(AbortSignal);
  });

  it("does not retry a timeout", async () => {
    const timeout = new Error("The operation timed out");
    timeout.name = "TimeoutError";
    mocks.generateContent.mockRejectedValueOnce(timeout);

    await expect(generateAnalysis(makePromptInput())).rejects.toBeInstanceOf(
      AnalysisFailedError,
    );
    expect(mocks.generateContent).toHaveBeenCalledTimes(1);
  });
});
