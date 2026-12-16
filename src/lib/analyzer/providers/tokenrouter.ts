import { logEvent } from "../log";
import {
  ProviderError,
  type ModelProvider,
  type ProviderFailureKind,
  type ProviderRequest,
  type ProviderResult,
} from "./types";

const DEFAULT_BASE_URL = "https://api.tokenrouter.com/v1";
const DEFAULT_MODEL = "deepseek/deepseek-v4.1-flash-1214-free";
const DEFAULT_MAX_OUTPUT_TOKENS = 8_192;

function parsePositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt((value ?? "").trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseRetryAfter(header: string | null): number | undefined {
  if (!header) return undefined;
  const seconds = Number.parseInt(header.trim(), 10);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
}

function classifyStatus(status: number): ProviderFailureKind {
  if (status === 429) return "rate_limit";
  if (status === 401 || status === 403) return "auth";
  if (status === 400 || status === 404 || status === 422) return "bad_request";
  if (status === 408) return "timeout";
  if (status >= 500 && status <= 599) return "unavailable";
  return "unknown";
}

type ChatMessageContent = string | { type?: string; text?: string }[] | null;

type ChatCompletionResponse = {
  choices?: {
    message?: { content?: ChatMessageContent };
    finish_reason?: string | null;
  }[];
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
  };
};

function readContent(content: ChatMessageContent): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part.text === "string" ? part.text : ""))
      .join("");
  }
  return "";
}

type TokenRouterConfig = {
  apiKey: string;
  baseUrl: string;
  model: string;
  maxOutputTokens: number;
};

export function readTokenRouterConfig(): TokenRouterConfig | null {
  const apiKey = process.env.TOKENROUTER_API_KEY?.trim();
  if (!apiKey) return null;

  const baseUrl = (process.env.TOKENROUTER_BASE_URL?.trim() || DEFAULT_BASE_URL)
    .replace(/\/+$/, "");
  const model = process.env.TOKENROUTER_MODEL?.trim() || DEFAULT_MODEL;

  return {
    apiKey,
    baseUrl,
    model,
    maxOutputTokens: parsePositiveInt(
      process.env.TOKENROUTER_MAX_OUTPUT_TOKENS,
      DEFAULT_MAX_OUTPUT_TOKENS,
    ),
  };
}

const JSON_ONLY_SYSTEM_SUFFIX = `

RESPONSE JSON SCHEMA (structure reference; the rules above remain authoritative for limits and enums):
`;

/**
 * OpenAI-compatible fallback provider (tokenrouter). Text-only: the model
 * cannot see the PDF, so the prompt is built without the inline-attachment
 * claims and `supportsPdf` is false.
 */
export function createTokenRouterProvider(): ModelProvider | null {
  const config = readTokenRouterConfig();
  if (!config) return null;

  return {
    id: "tokenrouter",
    model: config.model,
    supportsPdf: false,
    maxOutputTokens: config.maxOutputTokens,

    async generate(request: ProviderRequest): Promise<ProviderResult> {
      const url = `${config.baseUrl}/chat/completions`;
      const system = `${request.system}${JSON_ONLY_SYSTEM_SUFFIX}${JSON.stringify(
        request.jsonSchema,
      )}`;

      let response: Response;

      try {
        response = await fetch(url, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${config.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: config.model,
            messages: [
              { role: "system", content: system },
              { role: "user", content: request.userText },
            ],
            temperature: request.temperature,
            max_tokens: config.maxOutputTokens,
            response_format: { type: "json_object" },
            stream: false,
          }),
          signal: request.signal,
        });
      } catch (error) {
        const aborted =
          request.signal.aborted ||
          (error instanceof Error &&
            (error.name === "AbortError" || error.name === "TimeoutError"));

        throw new ProviderError({
          provider: "tokenrouter",
          kind: aborted ? "timeout" : "network",
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
      }

      if (!response.ok) {
        throw new ProviderError({
          provider: "tokenrouter",
          kind: classifyStatus(response.status),
          status: response.status,
          retryAfterSeconds: parseRetryAfter(
            response.headers.get("retry-after"),
          ),
          errorName: "HttpError",
        });
      }

      let payload: ChatCompletionResponse;

      try {
        payload = (await response.json()) as ChatCompletionResponse;
      } catch (error) {
        throw new ProviderError({
          provider: "tokenrouter",
          kind: "unavailable",
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
      }

      const choice = payload.choices?.[0];
      if (!choice) {
        throw new ProviderError({
          provider: "tokenrouter",
          kind: "unavailable",
          errorName: "EmptyChoices",
        });
      }

      if (choice.finish_reason === "length") {
        logEvent("provider_output_truncated", {
          provider: "tokenrouter",
          maxOutputTokens: config.maxOutputTokens,
        });
      }

      return {
        text: readContent(choice.message?.content ?? null),
        inputTokens: payload.usage?.prompt_tokens ?? null,
        outputTokens: payload.usage?.completion_tokens ?? null,
      };
    },
  };
}
