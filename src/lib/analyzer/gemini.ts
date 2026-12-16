import { AnalysisFailedError, ServiceBusyError } from "./errors";
import { logEvent } from "./log";
import {
  buildCorrectionPrompt,
  buildSystemInstruction,
  buildUserPrompt,
  type PromptInput,
} from "./prompt";
import {
  analysisPayloadSchema,
  geminiResponseJsonSchema,
} from "./schema";
import { MAX_MOCK_QUESTIONS } from "@/lib/constants";
import type { AnalysisPayload, MockQuestion } from "./types";
import {
  buildProviders,
  isTransientKind,
  ProviderError,
  type ModelProvider,
  type ProviderId,
  type ProviderResult,
  type ProviderSet,
} from "./providers";

/**
 * Per-attempt wall clock. A corrective retry only follows a *validation*
 * failure, which is fast. A timeout is not retried on the same provider: it
 * would time out again. The fallback provider gets its own budget, and the
 * total is capped by `MAX_MODEL_CALLS`, so the worst case stays inside the
 * route's 120s.
 */
export const ATTEMPT_TIMEOUT_MS = 22_000;

/** Hard ceiling on model calls for one analysis (retries and fallback included). */
export const MAX_MODEL_CALLS = 3;

/** Pause before retrying the same provider after a 5xx or socket failure. */
const RETRY_DELAY_MS = 800;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function stripCodeFences(value: string): string {
  const trimmed = value.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced?.[1]?.trim() ?? trimmed;
}

function stripMarkdown(value: string): string {
  return value
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*•]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

const LIGATURES: Record<string, string> = {
  "\uFB00": "ff",
  "\uFB01": "fi",
  "\uFB02": "fl",
  "\uFB03": "ffi",
  "\uFB04": "ffl",
  "\uFB05": "ft",
  "\uFB06": "st",
};

/**
 * Normalises typography, not wording. A quote copied from the rendered PDF can
 * differ from the extracted text by a ligature, a smart quote, an en dash, a
 * soft hyphen, a bullet glyph, or a hyphen inserted at a line break. Those are
 * formatting, and forgiving them is the difference between "the model
 * paraphrased" and "the same words, different bytes". A paraphrase still fails.
 */
export function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\uFB00-\uFB06]/g, (char) => LIGATURES[char] ?? char)
    .replace(/[\u00AD\u200B-\u200D\uFEFF]/g, "")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    // A hyphen at a line break belongs to the word, not the gap: "self-\nserve".
    .replace(/([a-z0-9])-\s+([a-z0-9])/g, "$1-$2")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[\s\u2022\u00B7\u2023\u25AA\u25E6*-]+/, "");
}

function extractNumbers(value: string): string[] {
  return value.match(/\d+(?:\.\d+)?/g) ?? [];
}

function findUnsupportedNumbers(original: string, rewritten: string): string[] {
  const originalNumbers = new Set(extractNumbers(original));
  const withoutPlaceholders = rewritten.replace(/\[[^\]]*\]/g, " ");

  return [...new Set(extractNumbers(withoutPlaceholders))].filter(
    (number) => !originalNumbers.has(number),
  );
}

function findUnsupportedPlaceholderNumbers(
  original: string,
  rewritten: string,
): string[] {
  const originalNumbers = new Set(extractNumbers(original));
  const placeholders = rewritten.match(/\[[^\]]+\]/g) ?? [];

  return placeholders.filter((placeholder) =>
    extractNumbers(placeholder).some((number) => !originalNumbers.has(number)),
  );
}

function sanitizeAnalysis(
  data: AnalysisPayload,
  promptInput: PromptInput,
): AnalysisPayload {
  const hasJobDescription =
    promptInput.input.jobDescription.trim().length > 0;

  return {
    ...data,
    scoreJustification: stripMarkdown(data.scoreJustification),
    recruiterSixSecondSkim: {
      ...data.recruiterSixSecondSkim,
      topSignals: data.recruiterSixSecondSkim.topSignals.map(stripMarkdown),
      scanFriction: data.recruiterSixSecondSkim.scanFriction.map(stripMarkdown),
      inferredLevel: stripMarkdown(
        data.recruiterSixSecondSkim.inferredLevel,
      ),
    },
    skillsAnalysis: data.skillsAnalysis.map((item) => ({
      ...item,
      skill: stripMarkdown(item.skill),
    })),
    strengths: data.strengths.map((item) => ({
      ...item,
      title: stripMarkdown(item.title),
      detail: stripMarkdown(item.detail),
    })),
    missing: data.missing.map((item) => ({
      ...item,
      title: stripMarkdown(item.title),
      detail: stripMarkdown(item.detail),
    })),
    bulletRewrites: data.bulletRewrites.map((item) => ({
      ...item,
      rewritten: stripMarkdown(item.rewritten),
      rationale: stripMarkdown(item.rationale),
    })),
    atsChecklist: data.atsChecklist.map((item) => ({
      ...item,
      item: stripMarkdown(item.item),
      fix: item.fix ? stripMarkdown(item.fix) : undefined,
    })),
    // Never strip the anchor: it has to stay a verbatim substring.
    mockQuestions: (data.mockQuestions ?? []).map((item) => ({
      ...item,
      question: stripMarkdown(item.question),
      why: stripMarkdown(item.why),
    })),
    jdKeywordMatrix: hasJobDescription ? data.jdKeywordMatrix : null,
  };
}

function validateEvidence(
  data: AnalysisPayload,
  promptInput: PromptInput,
): string[] {
  const issues: string[] = [];
  const resume = normalizeResume(promptInput.extracted.text);
  const hasJobDescription =
    promptInput.input.jobDescription.trim().length > 0;

  if (hasJobDescription && !data.jdKeywordMatrix) {
    issues.push(
      "jdKeywordMatrix: required when a job description is provided",
    );
  }

  const checkQuote = (label: string, quote: string) => {
    if (!quoteAppearsIn(resume, quote)) {
      issues.push(`${label}: quote is not a verbatim substring of the resume`);
    }
  };

  data.skillsAnalysis.forEach((item, index) => {
    checkQuote(`skillsAnalysis[${index}].evidenceQuote`, item.evidenceQuote);
  });

  data.strengths.forEach((item, index) => {
    checkQuote(`strengths[${index}].quote`, item.quote);
  });

  data.bulletRewrites.forEach((item, index) => {
    checkQuote(`bulletRewrites[${index}].original`, item.original);

    const unsupportedNumbers = findUnsupportedNumbers(
      item.original,
      item.rewritten,
    );
    if (unsupportedNumbers.length > 0) {
      issues.push(
        `bulletRewrites[${index}].rewritten: introduces numbers not present in the original (${unsupportedNumbers.join(", ")})`,
      );
    }

    const placeholderNumbers = findUnsupportedPlaceholderNumbers(
      item.original,
      item.rewritten,
    );
    if (placeholderNumbers.length > 0) {
      issues.push(
        `bulletRewrites[${index}].rewritten: use symbolic placeholders such as [X%] instead of invented numeric placeholders (${placeholderNumbers.join(", ")})`,
      );
    }
  });

  return issues;
}

export type NormalizedResume = {
  exact: string;
  /** `exact` with every hyphen removed, for words split at a line break. */
  loose: string;
};

export function normalizeResume(text: string): NormalizedResume {
  const exact = normalizeForMatch(text);
  return { exact, loose: exact.replace(/-/g, "") };
}

/**
 * True when the quote is present verbatim after typography normalisation.
 * Two forms are tried because extraction cannot tell "migra-\ntion" (one word)
 * from "self-\nserve" (a hyphenated compound).
 */
export function quoteAppearsIn(
  resume: NormalizedResume,
  quote: string,
): boolean {
  const needle = normalizeForMatch(quote);
  if (needle.length === 0) return false;
  if (resume.exact.includes(needle)) return true;
  return resume.loose.includes(needle.replace(/-/g, ""));
}

function missingRequirementTerms(data: AnalysisPayload): Set<string> {
  return new Set(
    [
      ...(data.jdKeywordMatrix?.missingCritical ?? []),
      ...(data.jdKeywordMatrix?.missingNiceToHave ?? []),
    ].map(normalizeForMatch),
  );
}

/**
 * Questions are advisory: they never affect the score and must never discard a
 * finished report. Anything we cannot verify against the document is dropped
 * here instead of failing the whole analysis, and the count is reported so the
 * UI can say how many were removed.
 */
export function repairQuestions(
  data: AnalysisPayload,
  promptInput: PromptInput,
): { payload: AnalysisPayload; dropped: number } {
  const questions = data.mockQuestions ?? [];
  const resume = normalizeResume(promptInput.extracted.text);
  const missingTerms = missingRequirementTerms(data);
  const seen = new Set<string>();
  const kept: MockQuestion[] = [];

  for (const item of questions) {
    if (item.category === "gap") {
      // A gap question is only meaningful against a declared requirement that
      // the resume does not evidence. Without a JD there is nothing to test.
      if (missingTerms.size === 0) continue;
      if (!missingTerms.has(normalizeForMatch(item.anchor))) continue;
    } else if (!quoteAppearsIn(resume, item.anchor)) {
      continue;
    }

    const key = normalizeForMatch(item.question).replace(/[^a-z0-9 ]/g, "");
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(item);
  }

  const capped = kept.slice(0, MAX_MOCK_QUESTIONS);

  return {
    payload: { ...data, mockQuestions: capped },
    dropped: questions.length - capped.length,
  };
}

function parseAndValidate(
  text: string,
  promptInput: PromptInput,
): ParseResult {
  let parsed: unknown;

  try {
    parsed = JSON.parse(stripCodeFences(text));
  } catch {
    return { ok: false, issues: ["Response was not valid JSON"] };
  }

  const result = analysisPayloadSchema.safeParse(parsed);
  if (!result.success) {
    return {
      ok: false,
      issues: result.error.issues.map(
        (issue) => `${issue.path.join(".") || "root"}: ${issue.message}`,
      ),
    };
  }

  const sanitized = sanitizeAnalysis(result.data, promptInput);
  const evidenceIssues = validateEvidence(sanitized, promptInput);
  if (evidenceIssues.length > 0) {
    return { ok: false, issues: evidenceIssues };
  }

  const repaired = repairQuestions(sanitized, promptInput);

  return {
    ok: true,
    value: repaired.payload,
    questionsDropped: repaired.dropped,
  };
}

type ParseResult =
  | { ok: true; value: AnalysisPayload; questionsDropped: number }
  | { ok: false; issues: string[] };

export type GeneratedAnalysis = {
  payload: AnalysisPayload;
  provider: ProviderId;
  attempts: number;
  inputTokens: number | null;
  outputTokens: number | null;
  questionsDropped: number;
};

export type GenerateOptions = {
  /** Override the env-built providers (tests). */
  providers?: ProviderSet;
  /** Calibration runs: use the configured fallback as the only provider. */
  fallbackOnly?: boolean;
};

export async function generateAnalysis(
  promptInput: PromptInput,
  options: GenerateOptions = {},
): Promise<GeneratedAnalysis> {
  const set = options.providers ?? buildProviders();
  const providers: ModelProvider[] = options.fallbackOnly
    ? set.fallback
      ? [set.fallback]
      : []
    : set.fallback
      ? [set.primary, set.fallback]
      : [set.primary];

  if (providers.length === 0) {
    throw new AnalysisFailedError(
      "The fallback provider is not configured. Add its API key and retry.",
    );
  }

  const systemInstruction = buildSystemInstruction(new Date());
  let providerIndex = 0;
  let attemptsOnProvider = 0;
  let calls = 0;
  let issues: string[] = [];
  let previousResponse = "";

  const switchProvider = (failure: ProviderError) => {
    const next = providers[providerIndex + 1];
    if (!next) return false;

    logEvent("provider_fallback", {
      from: providers[providerIndex].id,
      to: next.id,
      kind: failure.kind,
    });

    providerIndex += 1;
    attemptsOnProvider = 0;
    issues = [];
    previousResponse = "";
    return true;
  };

  while (calls < MAX_MODEL_CALLS) {
    const provider = providers[providerIndex];
    calls += 1;
    attemptsOnProvider += 1;

    const baseText = buildUserPrompt(promptInput, {
      vision: provider.supportsPdf,
    });
    const userText =
      issues.length > 0
        ? `${baseText}\n\n${buildCorrectionPrompt(issues, previousResponse)}`
        : baseText;

    let result: ProviderResult;

    try {
      result = await provider.generate({
        system: systemInstruction,
        userText,
        pdfBytes:
          provider.supportsPdf && promptInput.extracted.fileType === "pdf"
            ? promptInput.input.file.bytes
            : undefined,
        jsonSchema: geminiResponseJsonSchema,
        temperature: 0.2,
        signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS),
      });
    } catch (error) {
      const failure =
        error instanceof ProviderError
          ? error
          : new ProviderError({
              provider: provider.id,
              kind: "network",
              errorName: error instanceof Error ? error.name : "UnknownError",
            });

      logEvent("model_request_failed", {
        provider: provider.id,
        attempt: calls,
        kind: failure.kind,
        status: failure.status,
        errorName: failure.errorName,
      });

      if (!isTransientKind(failure.kind)) {
        // Auth or a bad request is a configuration problem. Falling back would
        // hide it; surface it instead.
        throw new AnalysisFailedError(
          "The analysis service could not complete this request. Please retry.",
        );
      }

      if (switchProvider(failure)) continue;

      // Only the primary (no fallback left to try) gets a short same-provider
      // retry. A failing fallback has exhausted the options.
      const canRetrySame =
        providerIndex === 0 &&
        attemptsOnProvider === 1 &&
        (failure.kind === "unavailable" || failure.kind === "network");

      if (canRetrySame) {
        await wait(RETRY_DELAY_MS);
        continue;
      }

      throw new ServiceBusyError(failure.retryAfterSeconds);
    }

    if (result.text.trim().length === 0) {
      issues = ["Empty response from the analysis service"];
      continue;
    }

    previousResponse = result.text;
    const parsed = parseAndValidate(result.text, promptInput);

    if (parsed.ok) {
      return {
        payload: parsed.value,
        provider: provider.id,
        attempts: calls,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        questionsDropped: parsed.questionsDropped,
      };
    }

    issues = parsed.issues;
    logEvent("model_validation_failed", {
      provider: provider.id,
      attempt: calls,
      issueCount: issues.length,
      issuePaths: issues
        .slice(0, 4)
        .map((issue) => issue.split(":")[0])
        .join(" | "),
    });

    // One corrective retry on the same provider, then try the fallback if one
    // is configured.
    if (attemptsOnProvider >= 2) {
      if (providerIndex + 1 < providers.length) {
        logEvent("provider_fallback", {
          from: provider.id,
          to: providers[providerIndex + 1].id,
          kind: "invalid_output",
        });
        providerIndex += 1;
        attemptsOnProvider = 0;
        issues = [];
        previousResponse = "";
        continue;
      }

      throw new AnalysisFailedError(
        "The analysis service returned an invalid report. Please retry.",
      );
    }
  }

  throw new AnalysisFailedError(
    "The analysis service returned an invalid report. Please retry.",
  );
}
