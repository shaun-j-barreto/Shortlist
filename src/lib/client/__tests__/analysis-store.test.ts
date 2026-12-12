import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearHistory,
  HISTORY_KEY,
  persistAnalysis,
  readSnapshot,
  removeEntry,
} from "@/lib/client/analysis-store";
import { SAMPLE_ANALYSIS } from "@/lib/client/sample-analysis";
import type { AnalyzeResponse } from "@/lib/analyzer/types";

function createStorage(): Storage {
  const store = new Map<string, string>();

  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => [...store.keys()][index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

function makeResponse(index: number): AnalyzeResponse {
  const response = structuredClone(SAMPLE_ANALYSIS);
  response.meta.analyzedAt = new Date(
    Date.UTC(2026, 0, 12, 9, 30 + index),
  ).toISOString();
  response.meta.fileName = `resume-${index}.pdf`;
  response.score = 70 + index;
  return response;
}

let storage: Storage;

beforeEach(() => {
  storage = createStorage();
  vi.stubGlobal("window", { localStorage: storage });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("analysis store", () => {
  it("strips the uploaded file name before persisting", () => {
    persistAnalysis(makeResponse(0));

    const raw = storage.getItem(HISTORY_KEY);
    expect(raw).toBeTruthy();
    expect(raw).not.toContain("fileName");
    expect(raw).not.toContain("resume-0.pdf");
    expect(readSnapshot().entries[0]?.data.meta.fileType).toBe("pdf");
  });

  it("keeps the newest three reports and selects the newest", () => {
    for (let index = 0; index < 7; index += 1) {
      persistAnalysis(makeResponse(index));
    }

    const snapshot = readSnapshot();
    expect(snapshot.entries).toHaveLength(3);
    expect(snapshot.entries.map((entry) => entry.data.score)).toEqual([
      76, 75, 74,
    ]);
    expect(snapshot.activeId).toBe(snapshot.entries[0]?.id);
  });

  it("does not duplicate the same analysis", () => {
    const response = makeResponse(0);
    persistAnalysis(response);
    persistAnalysis(response);

    expect(readSnapshot().entries).toHaveLength(1);
  });

  it("replaces a previous sample with the latest sample", () => {
    persistAnalysis(SAMPLE_ANALYSIS, { isSample: true });
    persistAnalysis(SAMPLE_ANALYSIS, { isSample: true });

    const entries = readSnapshot().entries;
    expect(entries).toHaveLength(1);
    expect(entries[0]?.isSample).toBe(true);
  });

  it("removes one report and keeps a valid active id", () => {
    persistAnalysis(makeResponse(0));
    persistAnalysis(makeResponse(1));
    const snapshot = readSnapshot();
    const removed = snapshot.entries[0];

    const next = removeEntry(removed.id, snapshot.activeId);

    expect(next.entries).toHaveLength(1);
    expect(next.activeId).toBe(next.entries[0]?.id);
    expect(readSnapshot().activeId).toBe(next.entries[0]?.id);
  });

  it("clears history and ignores corrupt storage data", () => {
    persistAnalysis(makeResponse(0));
    clearHistory();
    expect(readSnapshot().entries).toHaveLength(0);

    storage.setItem(HISTORY_KEY, "{not-json");
    expect(readSnapshot().entries).toHaveLength(0);
  });
});
