import { and, desc, eq, isNotNull, notInArray } from "drizzle-orm";
import { ANALYSIS_RETENTION_LIMIT } from "@/lib/constants";
import { getDb } from "@/lib/db";
import { analyses } from "@/lib/db/schema";
import type {
  AnalysisTelemetry,
  AnalyzeInput,
  AnalyzeResponse,
  FileType,
  HistoryEntry,
} from "@/lib/analyzer/types";

type AnalysisRow = typeof analyses.$inferSelect;

/**
 * Slim projection for the dashboard sidebar. Deliberately excludes the analysis
 * and telemetry JSONB: a layout should not ship every report body to render a
 * list of titles.
 */
export type AnalysisSummary = {
  id: string;
  label: string;
  role: string;
  score: number;
  fileType: FileType;
  createdAt: string;
};

export type SaveAnalysisInput = {
  userId: string;
  input: AnalyzeInput;
  response: AnalyzeResponse;
  label: string;
  contentHash: string;
  telemetry?: AnalysisTelemetry;
};

export function buildReportLabel(role: string, targetCompany: string): string {
  const trimmedRole = role.trim();
  const trimmedCompany = targetCompany.trim();
  const base = trimmedCompany
    ? `${trimmedRole} · ${trimmedCompany}`
    : trimmedRole || "Untitled analysis";

  return base.slice(0, 80);
}

export function toHistoryEntry(row: AnalysisRow): HistoryEntry {
  return {
    id: row.id,
    savedAt: row.createdAt.toISOString(),
    label: row.label,
    data: {
      score: row.score,
      analysis: row.analysis,
      deterministic: row.deterministic,
      meta: {
        role: row.role,
        experience: row.experience,
        domain: row.domain,
        targetCompany: row.targetCompany,
        hasJobDescription: row.hasJobDescription,
        fileType: row.fileType,
        analyzedAt: row.createdAt.toISOString(),
        cached: false,
      },
    },
  };
}

/**
 * Upserts the report (identical input refreshes the newest row) and prunes to
 * the newest three in one Neon batch transaction. Returns the persisted id.
 */
export async function saveAnalysis({
  userId,
  input,
  response,
  label,
  contentHash,
  telemetry,
}: SaveAnalysisInput): Promise<string> {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date();
  const ops = {
    latencyMs: telemetry?.latencyMs ?? null,
    attempts: telemetry?.attempts ?? null,
    inputTokens: telemetry?.inputTokens ?? null,
    outputTokens: telemetry?.outputTokens ?? null,
  };

  const values = {
    id,
    userId,
    label,
    role: input.role,
    experience: input.experience,
    domain: input.domain,
    targetCompany: input.targetCompany,
    hasJobDescription: input.jobDescription.trim().length > 0,
    score: response.score,
    fileType: input.file.fileType,
    contentHash,
    analysis: response.analysis,
    deterministic: response.deterministic,
    createdAt: now,
    ...ops,
  };

  const upsert = db
    .insert(analyses)
    .values(values)
    .onConflictDoUpdate({
      target: [analyses.userId, analyses.contentHash],
      set: {
        label,
        role: values.role,
        experience: values.experience,
        domain: values.domain,
        targetCompany: values.targetCompany,
        hasJobDescription: values.hasJobDescription,
        score: values.score,
        fileType: values.fileType,
        analysis: values.analysis,
        deterministic: values.deterministic,
        createdAt: now,
        ...ops,
      },
    })
    .returning({ id: analyses.id });

  const keep = db
    .select({ id: analyses.id })
    .from(analyses)
    .where(eq(analyses.userId, userId))
    .orderBy(desc(analyses.createdAt))
    .limit(ANALYSIS_RETENTION_LIMIT);

  const prune = db
    .delete(analyses)
    .where(and(eq(analyses.userId, userId), notInArray(analyses.id, keep)));

  const [upserted] = await db.batch([upsert, prune]);
  const reportId = upserted[0]?.id;

  if (!reportId) {
    throw new Error("The analysis could not be persisted.");
  }

  return reportId;
}

export async function getAnalysisForUser(
  userId: string,
  reportId: string,
): Promise<HistoryEntry | null> {
  const db = getDb();
  const rows = await db
    .select()
    .from(analyses)
    .where(and(eq(analyses.id, reportId), eq(analyses.userId, userId)))
    .limit(1);

  const row = rows[0];
  return row ? toHistoryEntry(row) : null;
}

/**
 * Durable deduplication. A repeat submission of the same file and metadata
 * returns the stored report instead of paying for a second model call, so the
 * `analyses_user_hash_unique` index is the cache — it survives deploys and
 * spans every serverless instance.
 */
export async function getAnalysisByHash(
  userId: string,
  contentHash: string,
): Promise<HistoryEntry | null> {
  const db = getDb();
  const rows = await db
    .select()
    .from(analyses)
    .where(
      and(eq(analyses.userId, userId), eq(analyses.contentHash, contentHash)),
    )
    .limit(1);

  const row = rows[0];
  return row ? toHistoryEntry(row) : null;
}

export async function getRecentAnalyses(
  userId: string,
  limit = ANALYSIS_RETENTION_LIMIT,
): Promise<HistoryEntry[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(analyses)
    .where(eq(analyses.userId, userId))
    .orderBy(desc(analyses.createdAt))
    .limit(limit);

  return rows.map(toHistoryEntry);
}

/**
 * Projects an already-loaded report into a sidebar row, so a page that needs
 * both the report body and the history does not have to query twice.
 */
export function toAnalysisSummary(entry: HistoryEntry): AnalysisSummary {
  return {
    id: entry.id,
    label: entry.label,
    role: entry.data.meta.role,
    score: entry.data.score,
    fileType: entry.data.meta.fileType,
    createdAt: entry.savedAt,
  };
}

/** Sidebar projection: titles, scores, and dates only. */
export async function getAnalysisSummaries(
  userId: string,
  limit = ANALYSIS_RETENTION_LIMIT,
): Promise<AnalysisSummary[]> {
  const db = getDb();
  const rows = await db
    .select({
      id: analyses.id,
      label: analyses.label,
      role: analyses.role,
      score: analyses.score,
      fileType: analyses.fileType,
      createdAt: analyses.createdAt,
    })
    .from(analyses)
    .where(eq(analyses.userId, userId))
    .orderBy(desc(analyses.createdAt))
    .limit(limit);

  return rows.map((row) => ({
    id: row.id,
    label: row.label,
    role: row.role,
    score: row.score,
    fileType: row.fileType,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function deleteAnalysis(
  userId: string,
  reportId: string,
): Promise<boolean> {
  const db = getDb();
  const deleted = await db
    .delete(analyses)
    .where(and(eq(analyses.id, reportId), eq(analyses.userId, userId)))
    .returning({ id: analyses.id });

  return deleted.length > 0;
}

export async function deleteAllAnalyses(userId: string): Promise<void> {
  const db = getDb();
  await db.delete(analyses).where(eq(analyses.userId, userId));
}

/**
 * Share links are opt-in per report. The token is random and opaque; the
 * report is never reachable by id alone.
 */
export async function setShareToken(
  userId: string,
  reportId: string,
  token: string,
): Promise<boolean> {
  const db = getDb();
  const updated = await db
    .update(analyses)
    .set({ shareToken: token })
    .where(and(eq(analyses.id, reportId), eq(analyses.userId, userId)))
    .returning({ id: analyses.id });

  return updated.length > 0;
}

export async function clearShareToken(
  userId: string,
  reportId: string,
): Promise<boolean> {
  const db = getDb();
  const updated = await db
    .update(analyses)
    .set({ shareToken: null })
    .where(
      and(
        eq(analyses.id, reportId),
        eq(analyses.userId, userId),
        isNotNull(analyses.shareToken),
      ),
    )
    .returning({ id: analyses.id });

  return updated.length > 0;
}

/** Public lookup for `/s/[token]`. No user scope: the token is the capability. */
export async function getAnalysisByShareToken(
  token: string,
): Promise<HistoryEntry | null> {
  const db = getDb();
  const rows = await db
    .select()
    .from(analyses)
    .where(eq(analyses.shareToken, token))
    .limit(1);

  const row = rows[0];
  return row ? toHistoryEntry(row) : null;
}
