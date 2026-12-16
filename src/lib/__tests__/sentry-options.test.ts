import { describe, expect, it } from "vitest";
import { SENTRY_DATA_COLLECTION } from "@/lib/observability/sentry-options";

describe("SENTRY_DATA_COLLECTION", () => {
  it("collects no user identity, cookies, headers, or bodies", () => {
    expect(SENTRY_DATA_COLLECTION.userInfo).toBe(false);
    expect(SENTRY_DATA_COLLECTION.cookies).toBe(false);
    expect(SENTRY_DATA_COLLECTION.httpHeaders).toBe(false);
    expect(SENTRY_DATA_COLLECTION.httpBodies).toEqual([]);
    expect(SENTRY_DATA_COLLECTION.urlQueryParams).toBe(false);
  });

  it("records no model or database content", () => {
    expect(SENTRY_DATA_COLLECTION.genAI).toEqual({
      inputs: false,
      outputs: false,
    });
    expect(SENTRY_DATA_COLLECTION.databaseQueryData).toBe(false);
    expect(SENTRY_DATA_COLLECTION.stackFrameVariables).toBe(false);
    expect(SENTRY_DATA_COLLECTION.frameContextLines).toBe(0);
  });
});
