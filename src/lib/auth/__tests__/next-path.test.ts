import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/auth/next-path";

describe("safeNextPath", () => {
  it("keeps internal paths", () => {
    expect(safeNextPath("/reports/abc")).toBe("/reports/abc");
    expect(safeNextPath("/account")).toBe("/account");
    expect(safeNextPath(["/reports/abc", "/ignored"])).toBe("/reports/abc");
  });

  it("falls back to home for unsafe values", () => {
    expect(safeNextPath(undefined)).toBe("/");
    expect(safeNextPath("")).toBe("/");
    expect(safeNextPath("https://evil.example")).toBe("/");
    expect(safeNextPath("//evil.example")).toBe("/");
    expect(safeNextPath("/\\evil.example")).toBe("/");
    expect(safeNextPath("/login")).toBe("/");
  });
});
