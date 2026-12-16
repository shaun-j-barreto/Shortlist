import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";

describe("cn", () => {
  it("joins truthy class names and resolves Tailwind conflicts", () => {
    expect(cn("px-2", "px-4", false && "hidden", undefined)).toBe("px-4");
    expect(cn("text-sm", ["font-mono", ["tracking-tight"]])).toBe(
      "text-sm font-mono tracking-tight",
    );
  });
});
