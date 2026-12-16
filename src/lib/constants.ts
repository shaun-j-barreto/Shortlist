export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
export const MAX_FILE_SIZE_MB = MAX_FILE_SIZE_BYTES / (1024 * 1024);

/** Declared inflation ceiling for DOCX, checked before zip inflation begins. */
export const MAX_DOCX_UNCOMPRESSED_BYTES = 40 * 1024 * 1024;

export const MAX_JOB_DESCRIPTION_CHARS = 12_000;
export const MAX_ROLE_CHARS = 200;
export const MAX_EXPERIENCE_CHARS = 120;
export const MAX_DOMAIN_CHARS = 200;
export const MAX_COMPANY_CHARS = 200;
export const MAX_FILE_NAME_CHARS = 200;

export const MIN_EXTRACTED_TEXT_CHARS = 80;
export const MAX_PDF_PAGES = 40;
export const MAX_EXTRACTED_TEXT_CHARS = 200_000;

export const PDF_MIME = "application/pdf";
export const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export const ACCEPTED_MIME_TYPES = [PDF_MIME, DOCX_MIME] as const;

export const RATE_LIMIT_MAX_REQUESTS = 10;
export const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

/** Reports kept per signed-in user. Matches the monthly quota so the history
 * sidebar stays useful for a full period. */
export const ANALYSIS_RETENTION_LIMIT = 10;

/** Completed analyses allowed per user per calendar month (UTC). */
export const MONTHLY_ANALYSIS_QUOTA = 10;

export const RUBRIC_WEIGHTS_WITH_JD = {
  keywordAlignment: 0.3,
  impactQuantification: 0.25,
  atsHygiene: 0.2,
  clarityAndVerbs: 0.15,
  visualScannability: 0.1,
} as const;

export const RUBRIC_WEIGHTS_WITHOUT_JD = {
  impactQuantification: 0.35,
  keywordAlignment: 0.2,
  atsHygiene: 0.2,
  clarityAndVerbs: 0.15,
  visualScannability: 0.1,
} as const;

export const SKILL_DISTRIBUTION_CATEGORIES = [
  "Technical",
  "Soft",
  "Domain",
  "Certifications",
] as const;

/**
 * The kinds of ambiguity an interviewer probes. Each category answers "what is
 * unclear here?", which is what makes the questions useful rather than generic.
 */
export const MOCK_QUESTION_CATEGORIES = [
  "metric",
  "mechanism",
  "scope",
  "depth",
  "timeline",
  "seniority",
  "gap",
] as const;

/**
 * The model is told to aim for a target computed from the resume's substance
 * (see `questionTarget`). These are the absolute schema bounds: a thin resume
 * must never fail validation for producing fewer questions.
 */
export const MIN_MOCK_QUESTIONS = 4;
export const MAX_MOCK_QUESTIONS = 20;
