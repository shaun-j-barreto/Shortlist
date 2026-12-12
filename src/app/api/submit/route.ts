import { NextResponse } from "next/server";
import {
  analysisCache,
  hashAnalysisKey,
  rateLimiter,
} from "@/lib/analyzer/cache";
import { AppError } from "@/lib/analyzer/errors";
import { parseAnalyzeRequest } from "@/lib/analyzer/extract";
import { analyzeResume } from "@/lib/analyzer";
import { logEvent } from "@/lib/analyzer/log";
import { getAuth } from "@/lib/auth/server";
import { MONTHLY_ANALYSIS_QUOTA } from "@/lib/constants";
import {
  buildReportLabel,
  saveAnalysis,
} from "@/lib/db/queries/analyses";
import { getUsageCount, incrementUsage } from "@/lib/db/queries/usage";
import { currentPeriod, secondsUntilReset } from "@/lib/quota";
import type { ApiErrorBody, AnalyzeResponse } from "@/lib/analyzer/types";

export const runtime = "nodejs";
export const maxDuration = 60;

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

  // Burst protection only. The monthly quota lives in Postgres.
  const limit = rateLimiter.check(userId);

  if (!limit.allowed) {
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

  const period = currentPeriod();
  let used: number;

  try {
    used = await getUsageCount(userId, period);
  } catch (error) {
    logEvent("usage_check_failed", { errorName: getErrorName(error) });
    return jsonError(503, {
      error: "Your usage could not be checked. Please retry.",
      code: "INTERNAL_ERROR",
    });
  }

  if (used >= MONTHLY_ANALYSIS_QUOTA) {
    const retryAfter = secondsUntilReset();
    logEvent("quota_exhausted", { used, limit: MONTHLY_ANALYSIS_QUOTA });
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

  let formData: FormData;

  try {
    formData = await request.formData();
  } catch {
    return jsonError(400, {
      error: "The request body could not be read. Submit the form again.",
      code: "VALIDATION_ERROR",
    });
  }

  try {
    const input = await parseAnalyzeRequest(formData);
    const contentHash = hashAnalysisKey(input);
    const cacheKey = `${userId}:${contentHash}`;
    const cached = analysisCache.get(cacheKey);

    let response: AnalyzeResponse;

    if (cached) {
      logEvent("analysis_cache_hit", { fileType: cached.meta.fileType });
      response = { ...cached, meta: { ...cached.meta, cached: true } };
    } else {
      response = await analyzeResume(input);
      analysisCache.set(cacheKey, response);
    }

    let reportId: string;

    try {
      reportId = await saveAnalysis({
        userId,
        input,
        response,
        label: buildReportLabel(input.role, input.targetCompany),
        contentHash,
      });
    } catch (error) {
      logEvent("analysis_persist_failed", { errorName: getErrorName(error) });
      return jsonError(500, {
        error: "The report could not be saved. Please retry.",
        code: "INTERNAL_ERROR",
      });
    }

    try {
      await incrementUsage(userId, period);
    } catch (error) {
      // The report is already saved; a failed counter must not hide it.
      logEvent("usage_increment_failed", { errorName: getErrorName(error) });
    }

    const body: AnalyzeSuccessBody = { ...response, reportId };

    return NextResponse.json(body, {
      headers: { "X-Cache": cached ? "HIT" : "MISS" },
    });
  } catch (error) {
    if (error instanceof AppError) {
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

    logEvent("analysis_failed", { errorName: getErrorName(error) });
    return jsonError(500, {
      error: "Something went wrong while analyzing this resume. Please retry.",
      code: "INTERNAL_ERROR",
    });
  }
}
