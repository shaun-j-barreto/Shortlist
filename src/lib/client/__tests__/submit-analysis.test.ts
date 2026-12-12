import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isAnalyzeResponse,
  submitAnalysis,
} from "@/lib/client/submit-analysis";
import { SAMPLE_ANALYSIS } from "@/lib/client/sample-analysis";

function stubFetch(result: Response | Error): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      if (result instanceof Error) throw result;
      return result;
    }),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("submitAnalysis", () => {
  it("returns a validated analysis response and report id", async () => {
    stubFetch(
      new Response(
        JSON.stringify({ ...SAMPLE_ANALYSIS, reportId: "report-123" }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );

    const result = await submitAnalysis(new FormData());

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.score).toBe(78);
      expect(result.reportId).toBe("report-123");
    }
  });

  it("rejects a successful payload without a report id", async () => {
    stubFetch(
      new Response(JSON.stringify(SAMPLE_ANALYSIS), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const result = await submitAnalysis(new FormData());

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.message).toContain("could not be saved");
    }
  });

  it("surfaces the monthly quota error", async () => {
    stubFetch(
      new Response(
        JSON.stringify({
          error: "You have used all 10 analyses this month.",
          code: "QUOTA_EXCEEDED",
          retryAfter: 3600,
        }),
        { status: 429 },
      ),
    );

    const result = await submitAnalysis(new FormData());

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("QUOTA_EXCEEDED");
      expect(result.error.message).toContain("10 analyses");
    }
  });

  it("surfaces an unauthenticated response", async () => {
    stubFetch(
      new Response(
        JSON.stringify({
          error: "Sign in to analyze a resume.",
          code: "UNAUTHENTICATED",
        }),
        { status: 401 },
      ),
    );

    const result = await submitAnalysis(new FormData());

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("UNAUTHENTICATED");
      expect(result.error.message).toContain("Sign in");
    }
  });

  it("surfaces typed API errors and retry hints", async () => {
    stubFetch(
      new Response(
        JSON.stringify({
          error: "Too many analyses. Wait a few minutes.",
          code: "RATE_LIMITED",
          retryAfter: 120,
        }),
        { status: 429 },
      ),
    );

    const result = await submitAnalysis(new FormData());

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("RATE_LIMITED");
      expect(result.error.retryAfter).toBe(120);
      expect(result.error.message).toContain("Too many");
    }
  });

  it("falls back to a status message for non-JSON failures", async () => {
    stubFetch(new Response("payload too large", { status: 413 }));

    const result = await submitAnalysis(new FormData());

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.message.toLowerCase()).toContain("too large");
    }
  });

  it("rejects a malformed successful payload", async () => {
    stubFetch(new Response("{}", { status: 200 }));

    const result = await submitAnalysis(new FormData());

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.message).toContain("unexpected response");
    }
  });

  it("reports network failures", async () => {
    stubFetch(new TypeError("Failed to fetch"));

    const result = await submitAnalysis(new FormData());

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.message).toContain("Network error");
    }
  });

  it("marks aborted requests without an error toast", async () => {
    stubFetch(new DOMException("Aborted", "AbortError"));

    const result = await submitAnalysis(new FormData());

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.aborted).toBe(true);
  });
});

describe("isAnalyzeResponse", () => {
  it("accepts the specimen and rejects partial objects", () => {
    expect(isAnalyzeResponse(SAMPLE_ANALYSIS)).toBe(true);
    expect(isAnalyzeResponse({ score: 78 })).toBe(false);
    expect(
      isAnalyzeResponse({ ...SAMPLE_ANALYSIS, analysis: undefined }),
    ).toBe(false);
  });
});
