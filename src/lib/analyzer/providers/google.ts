import { GoogleGenAI } from "@google/genai";
import type { PartUnion } from "@google/genai";
import {
  ProviderError,
  type ModelProvider,
  type ProviderFailureKind,
  type ProviderRequest,
  type ProviderResult,
} from "./types";

const DEFAULT_MODEL = "gemini-3-flash-preview";
export const GOOGLE_MAX_OUTPUT_TOKENS = 24_576;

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

function isAbortError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "AbortError" || error.name === "TimeoutError")
  );
}

function classifyStatus(status: number): ProviderFailureKind {
  if (status === 429) return "rate_limit";
  if (status === 401 || status === 403) return "auth";
  if (status === 400 || status === 404 || status === 422) return "bad_request";
  if (status === 408) return "timeout";
  if (status >= 500 && status <= 599) return "unavailable";
  return "unknown";
}

function classifyError(error: unknown, signal: AbortSignal): ProviderError {
  const status = getErrorStatus(error);

  if (signal.aborted || isAbortError(error)) {
    return new ProviderError({
      provider: "google",
      kind: "timeout",
      status,
      errorName: getErrorName(error),
    });
  }

  if (status !== undefined) {
    return new ProviderError({
      provider: "google",
      kind: classifyStatus(status),
      status,
      errorName: getErrorName(error),
    });
  }

  // A non-API throw from the SDK is a socket/DNS/TLS failure in practice.
  return new ProviderError({
    provider: "google",
    kind: "network",
    errorName: getErrorName(error),
  });
}

type ResponseLike = {
  text?: string;
  candidates?: {
    content?: {
      parts?: { text?: string; thought?: boolean }[];
    };
  }[];
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
  };
};

/**
 * Reads only the answer text. The SDK's `response.text` getter logs a warning
 * whenever the response carries thought parts; filtering explicitly keeps the
 * log clean and guarantees thinking cannot reach the JSON parser.
 */
export function readResponseText(response: ResponseLike): string {
  const parts = response.candidates?.[0]?.content?.parts ?? [];
  const answer = parts
    .filter(
      (part): part is { text: string; thought?: boolean } =>
        typeof part.text === "string" && part.thought !== true,
    )
    .map((part) => part.text)
    .join("");

  return answer.length > 0 ? answer : (response.text ?? "");
}

export function createGoogleProvider(): ModelProvider {
  const model = process.env.GEMINI_MODEL ?? DEFAULT_MODEL;

  return {
    id: "google",
    model,
    supportsPdf: true,
    maxOutputTokens: GOOGLE_MAX_OUTPUT_TOKENS,

    async generate(request: ProviderRequest): Promise<ProviderResult> {
      const parts: PartUnion[] = [{ text: request.userText }];

      if (request.pdfBytes) {
        parts.push({
          inlineData: {
            mimeType: "application/pdf",
            data: Buffer.from(request.pdfBytes).toString("base64"),
          },
        });
      }

      try {
        const response = await getClient().models.generateContent({
          model,
          contents: parts,
          config: {
            temperature: request.temperature,
            systemInstruction: request.system,
            responseMimeType: "application/json",
            responseJsonSchema: request.jsonSchema,
            maxOutputTokens: GOOGLE_MAX_OUTPUT_TOKENS,
            thinkingConfig: { thinkingBudget: 1024 },
            abortSignal: request.signal,
          },
        });

        return {
          text: readResponseText(response),
          inputTokens: response.usageMetadata?.promptTokenCount ?? null,
          outputTokens: response.usageMetadata?.candidatesTokenCount ?? null,
        };
      } catch (error) {
        throw classifyError(error, request.signal);
      }
    },
  };
}
