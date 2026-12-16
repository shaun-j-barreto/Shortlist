import { describe, expect, it } from "vitest";
import {
  buildReportLabel,
  toHistoryEntry,
} from "@/lib/db/queries/analyses";
import { SAMPLE_ANALYSIS } from "@/lib/client/sample-analysis";
import type { analyses } from "@/lib/db/schema";

type AnalysisRow = typeof analyses.$inferSelect;

function makeRow(overrides: Partial<AnalysisRow> = {}): AnalysisRow {
  return {
    id: "report-1",
    userId: "user-1",
    label: "Engineer · Stripe",
    role: "Engineer",
    experience: "6+ years",
    domain: "SaaS",
    targetCompany: "Stripe",
    hasJobDescription: true,
    score: 78,
    fileType: "pdf",
    contentHash: "hash",
    analysis: SAMPLE_ANALYSIS.analysis,
    deterministic: SAMPLE_ANALYSIS.deterministic,
    createdAt: new Date("2026-12-12T09:00:00.000Z"),
    latencyMs: null,
    attempts: null,
    inputTokens: null,
    outputTokens: null,
    shareToken: null,
    ...overrides,
  };
}

describe("buildReportLabel", () => {
  it("joins role and company", () => {
    expect(buildReportLabel(" Engineer ", " Stripe ")).toBe("Engineer · Stripe");
  });

  it("falls back when fields are empty", () => {
    expect(buildReportLabel("Engineer", "")).toBe("Engineer");
    expect(buildReportLabel("", "Stripe")).toBe(" · Stripe");
    expect(buildReportLabel("", "")).toBe("Untitled analysis");
  });

  it("caps the label at 80 characters", () => {
    const label = buildReportLabel("R".repeat(120), "C".repeat(120));
    expect(label).toHaveLength(80);
  });
});

describe("toHistoryEntry", () => {
  it("maps a row without leaking the uploaded file name", () => {
    const entry = toHistoryEntry(makeRow());

    expect(entry.id).toBe("report-1");
    expect(entry.savedAt).toBe("2026-12-12T09:00:00.000Z");
    expect(entry.label).toBe("Engineer · Stripe");
    expect(entry.data.score).toBe(78);
    expect(entry.data.meta.fileType).toBe("pdf");
    expect(entry.data.meta.role).toBe("Engineer");
    expect("fileName" in entry.data.meta).toBe(false);
  });
});
