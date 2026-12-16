import { describe, expect, it } from "vitest";
import { scrubPayload, scrubText } from "@/lib/observability/scrub";

describe("scrubText", () => {
  it("redacts email addresses", () => {
    expect(scrubText("Contact priya.raman@example.com for details")).toBe(
      "Contact [email] for details",
    );
  });

  it("redacts phone numbers", () => {
    expect(scrubText("Call +1 415 555 0142 now")).toBe("Call [phone] now");
    expect(scrubText("Call 415-555-0142")).toBe("Call [phone]");
  });

  it("redacts URLs, which carry LinkedIn and GitHub handles", () => {
    expect(scrubText("See linkedin.com/in/priyaraman or github.com/p/1")).toBe(
      "See [url] or [url]",
    );
  });

  it("truncates long strings instead of shipping them", () => {
    const long = "a".repeat(500);
    const scrubbed = scrubText(long);

    expect(scrubbed).toContain("[truncated]");
    expect(scrubbed.length).toBeLessThan(300);
  });

  it("leaves ordinary prose intact", () => {
    expect(scrubText("Model returned invalid JSON on attempt 2")).toBe(
      "Model returned invalid JSON on attempt 2",
    );
  });
});

describe("scrubPayload", () => {
  it("scrubs nested strings and drops request payloads entirely", () => {
    const event = {
      message: "Failed for priya.raman@example.com",
      request: { data: "resume text".repeat(100) },
      extra: {
        nested: ["call 415-555-0142", { linkedin: "https://linkedin.com/in/x" }],
      },
    };

    const scrubbed = scrubPayload(event);

    expect(scrubbed.message).toBe("Failed for [email]");
    expect(scrubbed.request).toBe("[omitted]");
    expect(JSON.stringify(scrubbed)).not.toContain("@");
    expect(JSON.stringify(scrubbed)).not.toContain("415");
  });

  it("caps arrays and recursion depth", () => {
    const wide = scrubPayload({ list: Array.from({ length: 120 }, (_, i) => i) });
    expect(wide.list).toHaveLength(50);

    let deep: Record<string, unknown> = { leaf: "x" };
    for (let i = 0; i < 12; i += 1) deep = { deep };
    expect(JSON.stringify(scrubPayload(deep))).toContain("[depth-limit]");
  });

  it("keeps numbers and booleans intact", () => {
    expect(scrubPayload({ latencyMs: 1840, ok: true, missing: null })).toEqual({
      latencyMs: 1840,
      ok: true,
      missing: null,
    });
  });
});
