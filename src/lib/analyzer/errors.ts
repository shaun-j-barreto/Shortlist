import { MAX_FILE_SIZE_MB } from "@/lib/constants";
import type { ApiErrorCode } from "./types";

type AppErrorOptions = {
  details?: Record<string, string>;
  retryAfter?: number;
};

export class AppError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly details?: Record<string, string>;
  readonly retryAfter?: number;

  constructor(
    code: ApiErrorCode,
    message: string,
    status: number,
    options: AppErrorOptions = {},
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
    this.details = options.details;
    this.retryAfter = options.retryAfter;
  }
}

export class FileTooLargeError extends AppError {
  constructor() {
    super(
      "FILE_TOO_LARGE",
      `File is too large. Upload a resume under ${MAX_FILE_SIZE_MB} MB.`,
      413,
    );
    this.name = "FileTooLargeError";
  }
}

export class UnsupportedFileTypeError extends AppError {
  constructor(
    message = "Unsupported file type. Upload a PDF or DOCX resume.",
  ) {
    super("UNSUPPORTED_FILE_TYPE", message, 415);
    this.name = "UnsupportedFileTypeError";
  }
}

export class UnreadableFileError extends AppError {
  constructor(
    message = "We could not read this file. It may be corrupted, password-protected, or not a valid document.",
  ) {
    super("UNREADABLE_FILE", message, 422);
    this.name = "UnreadableFileError";
  }
}

export class ScannedPdfError extends AppError {
  constructor() {
    super(
      "SCANNED_PDF",
      "This PDF appears to be scanned or image-only. Upload a text-based PDF or DOCX so the analysis can quote your resume accurately.",
      422,
    );
    this.name = "ScannedPdfError";
  }
}

/**
 * Both model providers are unavailable or rate limited. Distinct from a
 * validation failure: nothing is wrong with the request, and no quota unit is
 * charged.
 */
export class ServiceBusyError extends AppError {
  constructor(retryAfterSeconds = 60) {
    super(
      "SERVICE_BUSY",
      "The analysis service is busy right now. Your quota was not charged. Please retry in a minute.",
      503,
      { retryAfter: Math.max(1, Math.round(retryAfterSeconds)) },
    );
    this.name = "ServiceBusyError";
  }
}

export class AnalysisFailedError extends AppError {
  constructor(
    message = "The analysis service could not complete this request. Please retry.",
  ) {
    super("ANALYSIS_FAILED", message, 502);
    this.name = "AnalysisFailedError";
  }
}
