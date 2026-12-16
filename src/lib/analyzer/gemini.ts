import { GoogleGenAI } from "@google/genai";
import type { PartUnion } from "@google/genai";
import { AnalysisFailedError } from "./errors";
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
import type { AnalysisPayload } from "./types";

const MODEL = process.env.GEMINI_MODEL ?? "gemini-3-flash-preview";
const MAX_ATTEMPTS = 2;

/**
 * Per-attempt wall clock. A corrective retry only follows a *validation*
 * failure, which is fast. A timeout is not retried: it would time out again.
 * Worst case is therefore 22s + one short retry, inside the route's 120s.
 */
export const ATTEMPT_TIMEOUT_MS = 22_000;

function isAbortError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "AbortError" || error.name === "TimeoutError")
  );
}

let client: GoogleGenAI | undefined;

function getClient(): GoogleGenAI {
  client ??= new GoogleGenAI({});
  return client;
}

function getErrorName(error: unknown): string {
  return error instanceof Error ? error.name : "UnknownError";
}

function getErrorStatus(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) return undefined;

  const status = (error as { status?: unknown }).status;
  return typeof status === "number" ? status : undefined;
}

function buildContentParts(promptInput: PromptInput): PartUnion[] {
  const prompt = buildUserPrompt(promptInput);

  if (promptInput.extracted.fileType === "pdf") {
    return [
      { text: prompt },
      {
        inlineData: {
          mimeType: "application/pdf",
          data: Buffer.from(promptInput.input.file.bytes).toString("base64"),
        },
      },
    ];
  }

  return [{ text: prompt }];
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

function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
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
    jdKeywordMatrix: hasJobDescription ? data.jdKeywordMatrix : null,
  };
}

function validateEvidence(
  data: AnalysisPayload,
  promptInput: PromptInput,
): string[] {
  const issues: string[] = [];
  const resume = normalizeForMatch(promptInput.extracted.text);
  const hasJobDescription =
    promptInput.input.jobDescription.trim().length > 0;

  if (hasJobDescription && !data.jdKeywordMatrix) {
    issues.push(
      "jdKeywordMatrix: required when a job description is provided",
    );
  }

  const checkQuote = (label: string, quote: string) => {
    if (!resume.includes(normalizeForMatch(quote))) {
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

type ParseResult =
  | { ok: true; value: AnalysisPayload }
  | { ok: false; issues: string[] };

export type GeneratedAnalysis = {
  payload: AnalysisPayload;
  attempts: number;
  inputTokens: number | null;
  outputTokens: number | null;
};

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
        (issue) =>
          `${issue.path.join(".") || "root"}: ${issue.message}`,
      ),
    };
  }

  const sanitized = sanitizeAnalysis(result.data, promptInput);
  const evidenceIssues = validateEvidence(sanitized, promptInput);
  if (evidenceIssues.length > 0) {
    return { ok: false, issues: evidenceIssues };
  }

  return { ok: true, value: sanitized };
}

export async function generateAnalysis(
  promptInput: PromptInput,
): Promise<GeneratedAnalysis> {
  const systemInstruction = buildSystemInstruction(new Date());
  const baseParts = buildContentParts(promptInput);
  let issues: string[] = [];
  let previousResponse = "";

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const contents: PartUnion[] =
      attempt === 0
        ? baseParts
        : [
            ...baseParts,
            { text: buildCorrectionPrompt(issues, previousResponse) },
          ];

    let responseText = "";
    let inputTokens: number | null = null;
    let outputTokens: number | null = null;

    try {
      const response = await getClient().models.generateContent({
        model: MODEL,
        contents,
        config: {
          temperature: 0.2,
          systemInstruction,
          responseMimeType: "application/json",
          responseJsonSchema: geminiResponseJsonSchema,
          maxOutputTokens: 24576,
          thinkingConfig: { thinkingBudget: 1024 },
          abortSignal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS),
        },
      });
      responseText = response.text ?? "";
      inputTokens = response.usageMetadata?.promptTokenCount ?? null;
      outputTokens = response.usageMetadata?.candidatesTokenCount ?? null;
    } catch (error) {
      logEvent("gemini_request_failed", {
        attempt: attempt + 1,
        errorName: getErrorName(error),
        status: getErrorStatus(error),
        timedOut: isAbortError(error),
      });

      if (isAbortError(error)) {
        throw new AnalysisFailedError(
          "The analysis took too long to complete. Please retry.",
        );
      }

      if (attempt === MAX_ATTEMPTS - 1) {
        throw new AnalysisFailedError(
          "The analysis service could not complete this request. Please retry.",
        );
      }

      issues = ["The analysis service returned an incomplete response"];
      continue;
    }

    if (responseText.trim().length === 0) {
      issues = ["Empty response from the analysis service"];
      continue;
    }

    previousResponse = responseText;
    const result = parseAndValidate(responseText, promptInput);
    if (result.ok) {
      return {
        payload: result.value,
        attempts: attempt + 1,
        inputTokens,
        outputTokens,
      };
    }

    issues = result.issues;
    logEvent("gemini_validation_failed", {
      attempt: attempt + 1,
      issueCount: issues.length,
      issuePaths: issues
        .slice(0, 4)
        .map((issue) => issue.split(":")[0])
        .join(" | "),
    });
  }

  throw new AnalysisFailedError(
    "The analysis service returned an invalid report. Please retry.",
  );
}
