import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createTokenRouterProvider,
  readTokenRouterConfig,
} from "@/lib/analyzer/providers/tokenrouter";
import { ProviderError } from "@/lib/analyzer/providers/types";

const ENV_KEYS = [
  "TOKENROUTER_API_KEY",
  "TOKENROUTER_BASE_URL",
  "TOKENROUTER_MODEL",
  "TOKENROUTER_MAX_OUTPUT_TOKENS",
] as const;

const originalEnv: Record<string, string | undefined> = {};

function request(overrides: { signal?: AbortSignal } = {}) {
  return {
    system: "You are a recruiter.",
    userText: "Evaluate this resume.",
    jsonSchema: { type: "object", properties: { ok: { type: "boolean" } } },
    temperature: 0.2,
    signal: overrides.signal ?? new AbortController().signal,
  };
}

function jsonResponse(
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {},
): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
}

const completion = {
  choices: [
    {
      message: { content: '{"ok":true}' },
      finish_reason: "stop",
    },
  ],
  usage: { prompt_tokens: 1200, completion_tokens: 340 },
};

beforeEach(() => {
  for (const key of ENV_KEYS) {
    originalEnv[key] = process.env[key];
    delete process.env[key];
  }
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("readTokenRouterConfig", () => {
  it("returns null without an API key", () => {
    expect(readTokenRouterConfig()).toBeNull();
    expect(createTokenRouterProvider()).toBeNull();
  });

  it("uses defaults and trims a trailing slash from the base URL", () => {
    process.env.TOKENROUTER_API_KEY = "secret-key";
    process.env.TOKENROUTER_BASE_URL = "https://api.tokenrouter.com/v1/";

    expect(readTokenRouterConfig()).toEqual({
      apiKey: "secret-key",
      baseUrl: "https://api.tokenrouter.com/v1",
      model: "deepseek/deepseek-v4.1-flash-1214-free",
      maxOutputTokens: 8192,
    });
  });

  it("reads model and output-token overrides", () => {
    process.env.TOKENROUTER_API_KEY = "secret-key";
    process.env.TOKENROUTER_MODEL = "custom/model";
    process.env.TOKENROUTER_MAX_OUTPUT_TOKENS = "4096";

    expect(readTokenRouterConfig()).toMatchObject({
      model: "custom/model",
      maxOutputTokens: 4096,
    });
  });

  it("falls back to the default cap on a non-numeric value", () => {
    process.env.TOKENROUTER_API_KEY = "secret-key";
    process.env.TOKENROUTER_MAX_OUTPUT_TOKENS = "lots";

    expect(readTokenRouterConfig()?.maxOutputTokens).toBe(8192);
  });
});

describe("tokenrouter provider", () => {
  it("is text-only", () => {
    process.env.TOKENROUTER_API_KEY = "secret-key";
    const provider = createTokenRouterProvider();

    expect(provider?.supportsPdf).toBe(false);
  });

  it("sends an OpenAI-compatible chat completion with a bearer key and schema", async () => {
    process.env.TOKENROUTER_API_KEY = "secret-key";
    const fetchMock = vi.fn(async () => jsonResponse(completion));
    vi.stubGlobal("fetch", fetchMock);

    const provider = createTokenRouterProvider();
    const result = await provider!.generate(request());

    expect(result).toEqual({
      text: '{"ok":true}',
      inputTokens: 1200,
      outputTokens: 340,
    });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://api.tokenrouter.com/v1/chat/completions");
    expect(init.method).toBe("POST");

    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer secret-key");
    expect(headers["Content-Type"]).toBe("application/json");

    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("deepseek/deepseek-v4.1-flash-1214-free");
    expect(body.response_format).toEqual({ type: "json_object" });
    expect(body.stream).toBe(false);
    expect(body.max_tokens).toBe(8192);
    expect(body.messages[0]).toMatchObject({ role: "system" });
    expect(body.messages[0].content).toContain("You are a recruiter.");
    expect(body.messages[0].content).toContain('"type":"object"');
    expect(body.messages[1]).toEqual({
      role: "user",
      content: "Evaluate this resume.",
    });
  });

  it("joins array content parts", async () => {
    process.env.TOKENROUTER_API_KEY = "secret-key";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          choices: [
            {
              message: {
                content: [{ type: "text", text: '{"ok":' }, { type: "text", text: "true}" }],
              },
              finish_reason: "stop",
            },
          ],
        }),
      ),
    );

    const result = await createTokenRouterProvider()!.generate(request());

    expect(result.text).toBe('{"ok":true}');
  });

  it("classifies 429 with retry-after as a rate limit", async () => {
    process.env.TOKENROUTER_API_KEY = "secret-key";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse(
          { error: { message: "slow down" } },
          { status: 429, headers: { "retry-after": "30" } },
        ),
      ),
    );

    await expect(createTokenRouterProvider()!.generate(request())).rejects.toMatchObject({
      kind: "rate_limit",
      status: 429,
      retryAfterSeconds: 30,
    });
  });

  it("classifies 503 as unavailable", async () => {
    process.env.TOKENROUTER_API_KEY = "secret-key";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({}, { status: 503 })),
    );

    await expect(
      createTokenRouterProvider()!.generate(request()),
    ).rejects.toMatchObject({ kind: "unavailable", status: 503 });
  });

  it("classifies 401 as auth", async () => {
    process.env.TOKENROUTER_API_KEY = "secret-key";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({}, { status: 401 })),
    );

    await expect(
      createTokenRouterProvider()!.generate(request()),
    ).rejects.toMatchObject({ kind: "auth", status: 401 });
  });

  it("classifies a socket failure as network", async () => {
    process.env.TOKENROUTER_API_KEY = "secret-key";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );

    await expect(
      createTokenRouterProvider()!.generate(request()),
    ).rejects.toMatchObject({ kind: "network" });
  });

  it("classifies an aborted request as a timeout", async () => {
    process.env.TOKENROUTER_API_KEY = "secret-key";
    const controller = new AbortController();
    controller.abort();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        const error = new Error("aborted");
        error.name = "AbortError";
        throw error;
      }),
    );

    await expect(
      createTokenRouterProvider()!.generate(
        request({ signal: controller.signal }),
      ),
    ).rejects.toMatchObject({ kind: "timeout" });
  });

  it("treats a malformed body as unavailable", async () => {
    process.env.TOKENROUTER_API_KEY = "secret-key";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("not json", { status: 200 })),
    );

    await expect(
      createTokenRouterProvider()!.generate(request()),
    ).rejects.toBeInstanceOf(ProviderError);
  });

  it("treats empty choices as unavailable", async () => {
    process.env.TOKENROUTER_API_KEY = "secret-key";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ choices: [] })),
    );

    await expect(
      createTokenRouterProvider()!.generate(request()),
    ).rejects.toMatchObject({ kind: "unavailable" });
  });

  it("returns truncated content so validation rejects it", async () => {
    process.env.TOKENROUTER_API_KEY = "secret-key";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          choices: [
            {
              message: { content: '{"ok":' },
              finish_reason: "length",
            },
          ],
        }),
      ),
    );

    const result = await createTokenRouterProvider()!.generate(request());

    expect(result.text).toBe('{"ok":');
  });
});
