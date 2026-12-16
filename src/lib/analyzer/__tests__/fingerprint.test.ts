import { describe, expect, it } from "vitest";
import { hashAnalysisKey } from "@/lib/analyzer/fingerprint";
import type { AnalyzeInput } from "@/lib/analyzer/types";

function makeInput(overrides: Partial<AnalyzeInput> = {}): AnalyzeInput {
  return {
    role: "Senior Software Engineer",
    experience: "7 years",
    domain: "SaaS",
    targetCompany: "Linear",
    jobDescription: "TypeScript and Node.js",
    file: {
      bytes: new Uint8Array([1, 2, 3, 4]),
      fileName: "resume.pdf",
      mimeType: "application/pdf",
      fileType: "pdf",
      size: 4,
    },
    ...overrides,
  };
}

describe("analysis fingerprint", () => {
  it("ignores the uploaded file name but respects content and fields", () => {
    const first = makeInput();
    const renamed = makeInput({
      file: { ...first.file, fileName: "other-name.pdf" },
    });
    const otherRole = makeInput({ role: "Data Analyst" });

    expect(hashAnalysisKey(first)).toBe(hashAnalysisKey(renamed));
    expect(hashAnalysisKey(first)).not.toBe(hashAnalysisKey(otherRole));
  });

  it("changes when the file bytes change", () => {
    const first = makeInput();
    const edited = makeInput({
      file: { ...first.file, bytes: new Uint8Array([1, 2, 3, 5]) },
    });

    expect(hashAnalysisKey(first)).not.toBe(hashAnalysisKey(edited));
  });

  it("changes when the job description changes", () => {
    const first = makeInput();
    const withJd = makeInput({ jobDescription: "Rust and Kubernetes" });

    expect(hashAnalysisKey(first)).not.toBe(hashAnalysisKey(withJd));
  });
});
