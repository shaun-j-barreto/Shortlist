import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGetSession: vi.fn(),
  headers: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));

vi.mock("next/headers", () => ({ headers: mocks.headers }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/auth/server", () => ({
  getAuth: () => ({ api: { getSession: mocks.apiGetSession } }),
}));

const { getSession, requireSession } = await import("@/lib/auth/session");
const { AuthUnavailableError } = await import("@/lib/auth/errors");

const session = {
  user: { id: "u1", email: "user@example.com", name: "User" },
  session: { id: "s1" },
};

beforeEach(() => {
  mocks.apiGetSession.mockReset();
  mocks.headers.mockReset();
  mocks.headers.mockResolvedValue(new Headers());
  mocks.redirect.mockClear();
});

describe("getSession", () => {
  it("returns the session without retrying when the first lookup works", async () => {
    mocks.apiGetSession.mockResolvedValue(session);

    await expect(getSession()).resolves.toBe(session);
    expect(mocks.apiGetSession).toHaveBeenCalledTimes(1);
  });

  it("returns null for a signed-out visitor", async () => {
    mocks.apiGetSession.mockResolvedValue(null);

    await expect(getSession()).resolves.toBeNull();
    expect(mocks.apiGetSession).toHaveBeenCalledTimes(1);
  });

  it("retries once after a transient failure", async () => {
    mocks.apiGetSession
      .mockRejectedValueOnce(new Error("connection reset"))
      .mockResolvedValueOnce(session);

    await expect(getSession()).resolves.toBe(session);
    expect(mocks.apiGetSession).toHaveBeenCalledTimes(2);
  });

  it("throws AuthUnavailableError instead of pretending nobody is signed in", async () => {
    mocks.apiGetSession.mockRejectedValue(new Error("timeout"));

    await expect(getSession()).rejects.toBeInstanceOf(AuthUnavailableError);
    expect(mocks.apiGetSession).toHaveBeenCalledTimes(2);
  });
});

describe("requireSession", () => {
  it("returns the session when present", async () => {
    mocks.apiGetSession.mockResolvedValue(session);

    await expect(requireSession("/dashboard")).resolves.toBe(session);
  });

  it("redirects a genuinely signed-out visitor to login", async () => {
    mocks.apiGetSession.mockResolvedValue(null);

    await expect(requireSession("/reports/1")).rejects.toThrow(
      "REDIRECT:/login?next=%2Freports%2F1",
    );
  });
});
