import type {
  AnalyzeResponse,
  HistoryEntry,
  StoredAnalysis,
} from "@/lib/analyzer/types";

export const HISTORY_KEY = "shortlist:v1:history";
export const ACTIVE_KEY = "shortlist:v1:active";
export const HISTORY_LIMIT = 3;

const LEGACY_KEYS = ["resume-data"];

type Snapshot = {
  entries: HistoryEntry[];
  activeId: string | null;
  error: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isStoredAnalysis(value: unknown): value is StoredAnalysis {
  if (!isRecord(value)) return false;
  if (typeof value.score !== "number") return false;
  if (!isRecord(value.meta)) return false;
  if (!isRecord(value.analysis)) return false;
  if (!isRecord(value.deterministic)) return false;

  const analysis = value.analysis;
  return (
    Array.isArray(analysis.strengths) &&
    Array.isArray(analysis.missing) &&
    Array.isArray(analysis.bulletRewrites) &&
    Array.isArray(analysis.atsChecklist) &&
    Array.isArray(analysis.skillsAnalysis) &&
    Array.isArray(analysis.skillDistribution)
  );
}

function isHistoryEntry(value: unknown): value is HistoryEntry {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.savedAt === "string" &&
    typeof value.label === "string" &&
    isStoredAnalysis(value.data)
  );
}

function readJson(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function removeKey(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Storage can be unavailable; in-memory state still works.
  }
}

function isStorageAccessible(): boolean {
  try {
    const probe = "__shortlist_probe__";
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

export function toStoredAnalysis(response: AnalyzeResponse): StoredAnalysis {
  const { meta, ...rest } = response;

  return {
    ...rest,
    meta: {
      role: meta.role,
      experience: meta.experience,
      domain: meta.domain,
      targetCompany: meta.targetCompany,
      hasJobDescription: meta.hasJobDescription,
      fileType: meta.fileType,
      analyzedAt: meta.analyzedAt,
      cached: meta.cached,
    },
  };
}

export function entryLabel(
  analysis: StoredAnalysis,
  isSample: boolean,
): string {
  if (isSample) {
    return `Sample audit · ${analysis.meta.role || "Specimen"}`.slice(0, 80);
  }

  const company = analysis.meta.targetCompany.trim();
  const base = company
    ? `${analysis.meta.role} · ${company}`
    : analysis.meta.role || "Untitled analysis";

  return base.slice(0, 80);
}

function makeId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }
}

export function readSnapshot(): Snapshot {
  const accessible = isStorageAccessible();
  const rawHistory = readJson(HISTORY_KEY);
  const entries = Array.isArray(rawHistory)
    ? rawHistory.filter(isHistoryEntry).slice(0, HISTORY_LIMIT)
    : [];

  const rawActive = readJson(ACTIVE_KEY);
  const activeId =
    typeof rawActive === "string" && entries.some((entry) => entry.id === rawActive)
      ? rawActive
      : (entries[0]?.id ?? null);

  return { entries, activeId, error: !accessible };
}

export function clearLegacyKeys(): void {
  for (const key of LEGACY_KEYS) removeKey(key);
}

export function persistAnalysis(
  response: AnalyzeResponse,
  options: { isSample?: boolean } = {},
): Snapshot {
  const isSample = options.isSample ?? false;
  const data = toStoredAnalysis(response);

  const entry: HistoryEntry = {
    id: makeId(),
    savedAt: new Date().toISOString(),
    label: entryLabel(data, isSample),
    isSample: isSample || undefined,
    data,
  };

  const previous = readSnapshot().entries;
  const deduped = previous.filter((item) => {
    if (isSample && item.isSample) return false;
    return !(
      item.data.meta.analyzedAt === data.meta.analyzedAt &&
      item.data.meta.role === data.meta.role &&
      item.data.score === data.score
    );
  });

  const entries = [entry, ...deduped].slice(0, HISTORY_LIMIT);
  const activeId = entry.id;

  writeJson(HISTORY_KEY, entries);
  writeJson(ACTIVE_KEY, activeId);
  clearLegacyKeys();

  return { entries, activeId, error: false };
}

export function setActiveEntry(id: string | null): void {
  if (id) writeJson(ACTIVE_KEY, id);
  else removeKey(ACTIVE_KEY);
}

export function removeEntry(id: string, activeId: string | null): Snapshot {
  const entries = readSnapshot().entries.filter((entry) => entry.id !== id);
  const nextActive =
    activeId === id ? (entries[0]?.id ?? null) : activeId;

  if (nextActive) writeJson(ACTIVE_KEY, nextActive);
  else removeKey(ACTIVE_KEY);

  if (entries.length === 0) removeKey(HISTORY_KEY);
  else writeJson(HISTORY_KEY, entries);

  return { entries, activeId: nextActive, error: false };
}

export function clearHistory(): Snapshot {
  removeKey(HISTORY_KEY);
  removeKey(ACTIVE_KEY);
  clearLegacyKeys();
  return { entries: [], activeId: null, error: false };
}
