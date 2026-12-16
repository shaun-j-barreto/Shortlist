import type {
  AnalyzeResponse,
  ApiErrorBody,
  ApiErrorCode,
} from "@/lib/analyzer/types";

export type SubmitError = {
  message: string;
  code?: ApiErrorCode;
  retryAfter?: number;
};

export type SubmitResult =
  | { ok: true; data: AnalyzeResponse; reportId: string }
  | { ok: false; error: SubmitError; aborted?: boolean };

const ERROR_CODES: readonly ApiErrorCode[] = [
  "VALIDATION_ERROR",
  "UNREADABLE_FILE",
  "FILE_TOO_LARGE",
  "UNSUPPORTED_FILE_TYPE",
  "SCANNED_PDF",
  "RATE_LIMITED",
  "QUOTA_EXCEEDED",
  "UNAUTHENTICATED",
  "ANALYSIS_FAILED",
  "SERVICE_BUSY",
  "INTERNAL_ERROR",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isApiError(value: unknown): value is ApiErrorBody {
  return (
    isRecord(value) &&
    typeof value.error === "string" &&
    ERROR_CODES.includes(value.code as ApiErrorCode)
  );
}

function readReportId(value: unknown): string | null {
  if (!isRecord(value)) return null;

  const reportId = value.reportId;
  return typeof reportId === "string" && reportId.length > 0 ? reportId : null;
}

export function isAnalyzeResponse(value: unknown): value is AnalyzeResponse {
  if (!isRecord(value)) return false;
  if (typeof value.score !== "number") return false;
  if (!isRecord(value.meta)) return false;
  if (!isRecord(value.deterministic)) return false;
  if (!isRecord(value.analysis)) return false;

  const analysis = value.analysis;
  if (!isRecord(analysis.rubricScores)) return false;
  if (!isRecord(analysis.recruiterSixSecondSkim)) return false;

  return (
    Array.isArray(analysis.strengths) &&
    Array.isArray(analysis.missing) &&
    Array.isArray(analysis.bulletRewrites) &&
    Array.isArray(analysis.atsChecklist) &&
    Array.isArray(analysis.skillsAnalysis) &&
    Array.isArray(analysis.skillDistribution) &&
    Array.isArray(analysis.recruiterSixSecondSkim.topSignals) &&
    Array.isArray(analysis.recruiterSixSecondSkim.scanFriction)
  );
}

function statusMessage(status: number): string {
  if (status === 413) {
    return "The upload is too large for the server. Try a smaller file.";
  }
  if (status === 401) {
    return "Sign in to analyze a resume.";
  }
  if (status === 429) {
    return "Too many analyses right now. Wait a few minutes and retry.";
  }
  if (status >= 500) {
    return "The analyzer hit an internal error. Please retry.";
  }
  return "The analysis could not be completed. Please retry.";
}

function headerRetryAfter(response: Response): number | undefined {
  const raw = response.headers.get("Retry-After");
  if (!raw) return undefined;

  const seconds = Number.parseInt(raw, 10);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
}

export async function submitAnalysis(
  formData: FormData,
  signal?: AbortSignal,
): Promise<SubmitResult> {
  let response: Response;

  try {
    response = await fetch("/api/submit", {
      method: "POST",
      body: formData,
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return { ok: false, aborted: true, error: { message: "Request cancelled." } };
    }
    return {
      ok: false,
      error: {
        message:
          "Network error. Check your connection, then run the analysis again.",
      },
    };
  }

  const raw = await response.text();
  let payload: unknown = null;

  try {
    payload = raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    if (isApiError(payload)) {
      return {
        ok: false,
        error: {
          message: payload.error,
          code: payload.code,
          retryAfter: payload.retryAfter ?? headerRetryAfter(response),
        },
      };
    }

    return {
      ok: false,
      error: {
        message: statusMessage(response.status),
        code: response.status === 429 ? "RATE_LIMITED" : undefined,
        retryAfter: headerRetryAfter(response),
      },
    };
  }

  if (!isAnalyzeResponse(payload)) {
    return {
      ok: false,
      error: {
        message:
          "The analyzer returned an unexpected response. Run the analysis again.",
      },
    };
  }

  const reportId = readReportId(payload);

  if (!reportId) {
    return {
      ok: false,
      error: {
        message:
          "The report was analyzed but could not be saved. Run the analysis again.",
      },
    };
  }

  return { ok: true, data: payload, reportId };
}
