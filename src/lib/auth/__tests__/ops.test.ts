import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  getSession: vi.fn(),
}));

vi.mock("next/navigation", () => ({ notFound: mocks.notFound }));
vi.mock("@/lib/auth/session", () => ({ getSession: mocks.getSession }));

const { requireOpsSession } = await import("@/lib/auth/ops");

const original = process.env.OPS_EMAILS;

const session = {
  user: { id: "u1", email: "Ops@Example.com", name: "Ops" },
  session: { id: "s1" },
};

beforeEach(() => {
  mocks.notFound.mockClear();
  mocks.getSession.mockReset();
});

afterEach(() => {
  if (original === undefined) delete process.env.OPS_EMAILS;
  else process.env.OPS_EMAILS = original;
});

describe("requireOpsSession", () => {
  it("404s when the allowlist is empty", async () => {
    process.env.OPS_EMAILS = "";
    mocks.getSession.mockResolvedValue(session);

    await expect(requireOpsSession()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mocks.notFound).toHaveBeenCalled();
  });

  it("404s when nobody is signed in", async () => {
    process.env.OPS_EMAILS = "ops@example.com";
    mocks.getSession.mockResolvedValue(null);

    await expect(requireOpsSession()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("404s for an email that is not on the list", async () => {
    process.env.OPS_EMAILS = "someone@example.com";
    mocks.getSession.mockResolvedValue(session);

    await expect(requireOpsSession()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("allows an allowlisted email regardless of case or spacing", async () => {
    process.env.OPS_EMAILS = " someone@example.com , OPS@example.com ";
    mocks.getSession.mockResolvedValue(session);

    await expect(requireOpsSession()).resolves.toBe(session);
    expect(mocks.notFound).not.toHaveBeenCalled();
  });
});
