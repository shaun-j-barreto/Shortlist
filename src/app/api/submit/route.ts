import { NextResponse } from "next/server";
import { analyzeResume } from "@/lib/analyzer";
import { AppError } from "@/lib/analyzer/errors";
import { parseAnalyzeRequest } from "@/lib/analyzer/extract";
import { hashAnalysisKey } from "@/lib/analyzer/fingerprint";
import { logEvent } from "@/lib/analyzer/log";
import type { AnalyzeResponse, ApiErrorBody } from "@/lib/analyzer/types";
import { getAuth } from "@/lib/auth/server";
import { MONTHLY_ANALYSIS_QUOTA } from "@/lib/constants";
import {
  buildReportLabel,
  getAnalysisByHash,
  saveAnalysis,
} from "@/lib/db/queries/analyses";
import { checkRateLimit } from "@/lib/db/queries/rate-limit";
import { recordOpsEvent, type OpsEvent } from "@/lib/db/queries/ops";
import { reserveUsage, settleUsage } from "@/lib/db/queries/usage";
import { currentPeriod, secondsUntilReset } from "@/lib/quota";

export const runtime = "nodejs";
export const maxDuration = 120;

type AnalyzeSuccessBody = AnalyzeResponse & { reportId: string };

function jsonError(
  status: number,
  body: ApiErrorBody,
  headers?: Record<string, string>,
): NextResponse<ApiErrorBody> {
  return NextResponse.json(body, { status, headers });
}

function getErrorName(error: unknown): string {
  return error instanceof Error ? error.name : "UnknownError";
}

/**
 * Best-effort release of a claimed quota unit. A failure here must never mask
 * the original error; the reservation expires on its own after three minutes.
 */
async function releaseQuota(userId: string, period: string): Promise<void> {
  try {
    await settleUsage(userId, period, false);
  } catch (error) {
    logEvent("usage_release_failed", { errorName: getErrorName(error) });
  }
}

/** Telemetry must never turn a working request into a failed one. */
async function countEvent(event: OpsEvent): Promise<void> {
  try {
    await recordOpsEvent(event);
  } catch (error) {
    logEvent("ops_event_failed", {
      failedEvent: event,
      errorName: getErrorName(error),
    });
  }
}

async function respondToAnalysisError(
  error: unknown,
  fallbackMessage: string,
): Promise<NextResponse<ApiErrorBody>> {
  if (error instanceof AppError) {
    // 4xx is a rejected input; 5xx (provider outage, invalid model output) is
    // a failed analysis, not a validation failure.
    await countEvent(
      error.status < 500 ? "validation_rejected" : "analysis_failed",
    );
    logEvent("analysis_rejected", {
      code: error.code,
      status: error.status,
    });
    return jsonError(
      error.status,
      {
        error: error.message,
        code: error.code,
        details: error.details,
        retryAfter: error.retryAfter,
      },
      error.retryAfter
        ? { "Retry-After": String(error.retryAfter) }
        : undefined,
    );
  }

  await countEvent("analysis_failed");
  logEvent("analysis_failed", { errorName: getErrorName(error) });
  return jsonError(500, {
    error: fallbackMessage,
    code: "INTERNAL_ERROR",
  });
}

export async function POST(request: Request): Promise<NextResponse> {
  let session: Awaited<
    ReturnType<ReturnType<typeof getAuth>["api"]["getSession"]>
  >;

  try {
    session = await getAuth().api.getSession({ headers: request.headers });
  } catch (error) {
    logEvent("auth_unavailable", { errorName: getErrorName(error) });
    return jsonError(503, {
      error: "Sign-in is temporarily unavailable. Please retry.",
      code: "INTERNAL_ERROR",
    });
  }

  if (!session) {
    return jsonError(401, {
      error: "Sign in to analyze a resume.",
      code: "UNAUTHENTICATED",
    });
  }

  const userId = session.user.id;
  const period = currentPeriod();

  // Burst protection. Durable and per account; the monthly quota is separate.
  let limit: Awaited<ReturnType<typeof checkRateLimit>>;

  try {
    limit = await checkRateLimit(userId);
  } catch (error) {
    logEvent("rate_limit_unavailable", { errorName: getErrorName(error) });
    return jsonError(503, {
      error: "Your request could not be checked. Please retry.",
      code: "INTERNAL_ERROR",
    });
  }

  if (!limit.allowed) {
    await countEvent("rate_limited");
    logEvent("rate_limited", { retryAfterSeconds: limit.retryAfterSeconds });
    return jsonError(
      429,
      {
        error: "Too many analyses. Please wait a few minutes and retry.",
        code: "RATE_LIMITED",
        retryAfter: limit.retryAfterSeconds,
      },
      { "Retry-After": String(limit.retryAfterSeconds) },
    );
  }

  let formData: FormData;

  try {
    formData = await request.formData();
  } catch {
    return jsonError(400, {
      error: "The request body could not be read. Submit the form again.",
      code: "VALIDATION_ERROR",
    });
  }

  let input: Awaited<ReturnType<typeof parseAnalyzeRequest>>;

  try {
    input = await parseAnalyzeRequest(formData);
  } catch (error) {
    return respondToAnalysisError(
      error,
      "Something went wrong while reading this resume. Please retry.",
    );
  }

  const contentHash = hashAnalysisKey(input);

  // Durable dedupe. A repeat submission returns the stored report without
  // spending quota or calling the model again.
  try {
    const existing = await getAnalysisByHash(userId, contentHash);

    if (existing) {
      await countEvent("dedupe_hit");
      logEvent("analysis_dedupe_hit", {
        fileType: existing.data.meta.fileType,
      });

      const body: AnalyzeSuccessBody = {
        ...existing.data,
        meta: {
          ...existing.data.meta,
          fileName: input.file.fileName,
          cached: true,
        },
        reportId: existing.id,
      };

      return NextResponse.json(body, { headers: { "X-Cache": "HIT" } });
    }
  } catch (error) {
    // A failed lookup must not block the analysis: the upsert below still
    // prevents a duplicate row.
    logEvent("analysis_dedupe_failed", { errorName: getErrorName(error) });
  }

  let reserved: boolean;

  try {
    reserved = await reserveUsage(userId, period);
  } catch (error) {
    logEvent("usage_reserve_failed", { errorName: getErrorName(error) });
    return jsonError(503, {
      error: "Your usage could not be checked. Please retry.",
      code: "INTERNAL_ERROR",
    });
  }

  if (!reserved) {
    await countEvent("quota_exceeded");
    const retryAfter = secondsUntilReset();
    logEvent("quota_exhausted", { limit: MONTHLY_ANALYSIS_QUOTA });
    return jsonError(
      429,
      {
        error: `You have used all ${MONTHLY_ANALYSIS_QUOTA} analyses this month. Your quota resets on the 1st.`,
        code: "QUOTA_EXCEEDED",
        retryAfter,
      },
      { "Retry-After": String(retryAfter) },
    );
  }

  let response: AnalyzeResponse;
  let telemetry: Awaited<
    ReturnType<typeof analyzeResume>
  >["telemetry"];

  try {
    const result = await analyzeResume(input);
    response = result.response;
    telemetry = result.telemetry;
  } catch (error) {
    await releaseQuota(userId, period);
    return respondToAnalysisError(
      error,
      "Something went wrong while analyzing this resume. Please retry.",
    );
  }

  let reportId: string;

  try {
    reportId = await saveAnalysis({
      userId,
      input,
      response,
      label: buildReportLabel(input.role, input.targetCompany),
      contentHash,
      telemetry,
    });
  } catch (error) {
    await releaseQuota(userId, period);
    logEvent("analysis_persist_failed", { errorName: getErrorName(error) });
    return jsonError(500, {
      error: "The report could not be saved. Please retry.",
      code: "INTERNAL_ERROR",
    });
  }

  try {
    await settleUsage(userId, period, true);
  } catch (error) {
    // The report is already saved; a failed settlement must not hide it. The
    // reservation is reclaimed as stale after three minutes.
    logEvent("usage_settle_failed", { errorName: getErrorName(error) });
  }

  await countEvent("analysis_completed");

  const body: AnalyzeSuccessBody = { ...response, reportId };

  return NextResponse.json(body, { headers: { "X-Cache": "MISS" } });
}
