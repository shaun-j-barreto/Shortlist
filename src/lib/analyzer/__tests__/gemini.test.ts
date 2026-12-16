import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { generateAnalysis } from "@/lib/analyzer/gemini";
import {
  AnalysisFailedError,
  ServiceBusyError,
} from "@/lib/analyzer/errors";
import {
  ProviderError,
  type ModelProvider,
  type ProviderRequest,
} from "@/lib/analyzer/providers/types";
import { computeDeterministic } from "@/lib/analyzer/deterministic";
import type { PromptInput } from "@/lib/analyzer/prompt";
import type {
  AnalysisPayload,
  MockQuestion,
} from "@/lib/analyzer/types";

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
): AnalysisPayload & { mockQuestions: MockQuestion[] } {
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
    mockQuestions: [
      {
        question:
          "You cut p95 latency 38% for 2.4M users. How was that number measured?",
        category: "metric",
        anchor: "cutting p95 latency 38% for 2.4M users.",
        why: "Tests whether the metric can be defended.",
      },
      {
        question: "What did you personally own in this migration?",
        category: "scope",
        anchor: "Mentored 6 engineers across 3 teams",
        why: "Separates own work from the team's.",
      },
      {
        question:
          "The role requires Kubernetes and the resume shows none. How would you close that gap?",
        category: "gap",
        anchor: "kubernetes",
        why: "Checks ramp-up speed on a missing requirement.",
      },
      {
        question:
          "What specifically reduced escaped defects by 27%?",
        category: "mechanism",
        anchor: "reduced escaped defects 27%.",
        why: "States the outcome without the mechanism.",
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

  it("drops a paraphrased question anchor instead of failing the report", async () => {
    const invalid = makePayload({
      jdKeywordMatrix: {
        matched: [],
        missingCritical: ["kubernetes"],
        missingNiceToHave: [],
        semanticMatches: [],
      },
    });
    invalid.mockQuestions[0] = {
      question: "How was the 38% latency win measured?",
      category: "metric",
      anchor: "reduced latency by 38 percent",
      why: "Tests whether the metric can be defended.",
    };

    respondWith(JSON.stringify(invalid));

    const result = await generateAnalysis(
      makePromptInput({ jobDescription: "Kubernetes and Go" }),
    );

    expect(mocks.generateContent).toHaveBeenCalledTimes(1);
    expect(result.questionsDropped).toBe(1);
    expect(result.payload.mockQuestions).toHaveLength(3);
    expect(
      result.payload.mockQuestions?.some(
        (item) => item.question === "How was the 38% latency win measured?",
      ),
    ).toBe(false);
  });

  it("drops a gap question that names a requirement the candidate has", async () => {
    const invalid = makePayload({
      jdKeywordMatrix: {
        matched: ["typescript"],
        missingCritical: ["kubernetes"],
        missingNiceToHave: [],
        semanticMatches: [],
      },
    });
    invalid.mockQuestions[2] = {
      question: "Would you say your TypeScript is production grade?",
      category: "gap",
      anchor: "typescript",
      why: "Probes a gap that does not exist.",
    };

    respondWith(JSON.stringify(invalid));

    const result = await generateAnalysis(
      makePromptInput({ jobDescription: "TypeScript and Kubernetes" }),
    );

    expect(result.questionsDropped).toBe(1);
    expect(result.payload.mockQuestions).toHaveLength(3);
  });

  it("drops a duplicated question", async () => {
    const payload = makePayload({
      jdKeywordMatrix: {
        matched: [],
        missingCritical: ["kubernetes"],
        missingNiceToHave: [],
        semanticMatches: [],
      },
    });
    const [first] = payload.mockQuestions;
    payload.mockQuestions = [...payload.mockQuestions, first];

    respondWith(JSON.stringify(payload));

    const result = await generateAnalysis(
      makePromptInput({ jobDescription: "Kubernetes and Go" }),
    );

    expect(result.questionsDropped).toBe(1);
    expect(result.payload.mockQuestions).toHaveLength(4);
  });

  it("strips Markdown from a question without touching its anchor", async () => {
    const payload = makePayload();
    payload.mockQuestions[0] = {
      question: "**How** was the `38%` measured?",
      category: "metric",
      anchor: "cutting p95 latency 38% for 2.4M users.",
      why: "Probes **measurement** rigour.",
    };

    respondWith(JSON.stringify(payload));

    const result = await generateAnalysis(makePromptInput());

    expect(result.payload.mockQuestions?.[0]?.question).toBe(
      "How was the 38% measured?",
    );
    expect(result.payload.mockQuestions?.[0]?.anchor).toBe(
      "cutting p95 latency 38% for 2.4M users.",
    );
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

  it("reports the service busy when the request itself fails twice", async () => {
    mocks.generateContent.mockRejectedValueOnce(new Error("network"));
    mocks.generateContent.mockRejectedValueOnce(new Error("network"));

    await expect(generateAnalysis(makePromptInput())).rejects.toBeInstanceOf(
      ServiceBusyError,
    );
    expect(mocks.generateContent).toHaveBeenCalledTimes(2);
  });

  it("passes an abort signal on every attempt", async () => {
    respondWith(JSON.stringify(makePayload()));

    await generateAnalysis(makePromptInput());

    const call = mocks.generateContent.mock.calls[0]?.[0] as {
      config?: { abortSignal?: unknown };
    };
    expect(call.config?.abortSignal).toBeInstanceOf(AbortSignal);
  });

  it("does not retry a timeout and reports the service busy", async () => {
    const timeout = new Error("The operation timed out");
    timeout.name = "TimeoutError";
    mocks.generateContent.mockRejectedValueOnce(timeout);

    await expect(generateAnalysis(makePromptInput())).rejects.toBeInstanceOf(
      ServiceBusyError,
    );
    expect(mocks.generateContent).toHaveBeenCalledTimes(1);
  });
});

type FakeProvider = ModelProvider & {
  generate: Mock<
    (request: ProviderRequest) => Promise<{
      text: string;
      inputTokens: number | null;
      outputTokens: number | null;
    }>
  >;
};

function fakeProvider(
  id: ModelProvider["id"],
  generate: (request: ProviderRequest) => Promise<{
    text: string;
    inputTokens: number | null;
    outputTokens: number | null;
  }>,
  overrides: Partial<ModelProvider> = {},
): FakeProvider {
  return {
    id,
    model: `${id}-test`,
    supportsPdf: id === "google",
    maxOutputTokens: 8192,
    ...overrides,
    generate: vi.fn(generate),
  };
}

function validResponse() {
  return {
    text: JSON.stringify(makePayload()),
    inputTokens: 1_000,
    outputTokens: 500,
  };
}

function providerFailure(
  provider: ModelProvider["id"],
  kind: "rate_limit" | "unavailable" | "network" | "timeout" | "auth",
): ProviderError {
  return new ProviderError({ provider, kind });
}

describe("provider fallback", () => {
  it("switches to the fallback when the primary is rate limited", async () => {
    const primary = fakeProvider("google", async () => {
      throw providerFailure("google", "rate_limit");
    });
    const fallback = fakeProvider("tokenrouter", async () => validResponse());

    const result = await generateAnalysis(makePromptInput(), {
      providers: { primary, fallback },
    });

    expect(result.provider).toBe("tokenrouter");
    expect(result.attempts).toBe(2);
    expect(primary.generate).toHaveBeenCalledTimes(1);
    expect(fallback.generate).toHaveBeenCalledTimes(1);
  });

  it("switches to the fallback when the primary is unavailable", async () => {
    const primary = fakeProvider("google", async () => {
      throw providerFailure("google", "unavailable");
    });
    const fallback = fakeProvider("tokenrouter", async () => validResponse());

    const result = await generateAnalysis(makePromptInput(), {
      providers: { primary, fallback },
    });

    expect(result.provider).toBe("tokenrouter");
  });

  it("does not fall back on an auth error", async () => {
    const primary = fakeProvider("google", async () => {
      throw providerFailure("google", "auth");
    });
    const fallback = fakeProvider("tokenrouter", async () => validResponse());

    await expect(
      generateAnalysis(makePromptInput(), {
        providers: { primary, fallback },
      }),
    ).rejects.toBeInstanceOf(AnalysisFailedError);
    expect(fallback.generate).not.toHaveBeenCalled();
  });

  it("retries the same provider for a validation failure before touching the fallback", async () => {
    let call = 0;
    const primary = fakeProvider("google", async () => {
      call += 1;
      return call === 1
        ? { text: "not json", inputTokens: 100, outputTokens: 10 }
        : validResponse();
    });
    const fallback = fakeProvider("tokenrouter", async () => validResponse());

    const result = await generateAnalysis(makePromptInput(), {
      providers: { primary, fallback },
    });

    expect(result.provider).toBe("google");
    expect(primary.generate).toHaveBeenCalledTimes(2);
    expect(fallback.generate).not.toHaveBeenCalled();
  });

  it("uses the fallback after two invalid responses from the primary", async () => {
    const primary = fakeProvider("google", async () => ({
      text: "not json",
      inputTokens: 100,
      outputTokens: 10,
    }));
    const fallback = fakeProvider("tokenrouter", async () => validResponse());

    const result = await generateAnalysis(makePromptInput(), {
      providers: { primary, fallback },
    });

    expect(result.provider).toBe("tokenrouter");
    expect(primary.generate).toHaveBeenCalledTimes(2);
    expect(fallback.generate).toHaveBeenCalledTimes(1);
  });

  it("reports the service busy when both providers are down", async () => {
    const primary = fakeProvider("google", async () => {
      throw providerFailure("google", "rate_limit");
    });
    const fallback = fakeProvider("tokenrouter", async () => {
      throw providerFailure("tokenrouter", "unavailable");
    });

    await expect(
      generateAnalysis(makePromptInput(), {
        providers: { primary, fallback },
      }),
    ).rejects.toBeInstanceOf(ServiceBusyError);
    expect(primary.generate).toHaveBeenCalledTimes(1);
    expect(fallback.generate).toHaveBeenCalledTimes(1);
  });

  it("tells a text-only fallback that it cannot see the layout", async () => {
    const input = makePromptInput();
    input.input.file.fileType = "pdf";
    input.extracted.fileType = "pdf";

    const primary = fakeProvider("google", async () => {
      throw providerFailure("google", "unavailable");
    });
    const fallback = fakeProvider("tokenrouter", async () => validResponse());

    await generateAnalysis(input, { providers: { primary, fallback } });

    const primaryRequest = primary.generate.mock.calls[0]?.[0] as ProviderRequest;
    const fallbackRequest = fallback.generate.mock.calls[0]?.[0] as ProviderRequest;

    expect(primaryRequest.pdfBytes).toBeInstanceOf(Uint8Array);
    expect(primaryRequest.userText).toContain("raw PDF is attached");
    expect(fallbackRequest.pdfBytes).toBeUndefined();
    expect(fallbackRequest.userText).toContain("you cannot see its layout");
  });

  it("runs only the fallback when fallbackOnly is set", async () => {
    const primary = fakeProvider("google", async () => validResponse());
    const fallback = fakeProvider("tokenrouter", async () => validResponse());

    const result = await generateAnalysis(makePromptInput(), {
      providers: { primary, fallback },
      fallbackOnly: true,
    });

    expect(result.provider).toBe("tokenrouter");
    expect(primary.generate).not.toHaveBeenCalled();
  });

  it("fails clearly when fallbackOnly is requested without a fallback", async () => {
    const primary = fakeProvider("google", async () => validResponse());

    await expect(
      generateAnalysis(makePromptInput(), {
        providers: { primary, fallback: null },
        fallbackOnly: true,
      }),
    ).rejects.toBeInstanceOf(AnalysisFailedError);
  });

  it("does not retry a rate limit on a lone provider", async () => {
    const primary = fakeProvider("google", async () => {
      throw providerFailure("google", "rate_limit");
    });

    await expect(
      generateAnalysis(makePromptInput(), {
        providers: { primary, fallback: null },
      }),
    ).rejects.toBeInstanceOf(ServiceBusyError);
    expect(primary.generate).toHaveBeenCalledTimes(1);
  });
});
