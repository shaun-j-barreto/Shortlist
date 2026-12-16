import { MOCK_QUESTION_CATEGORIES } from "@/lib/constants";
import type { ProviderId } from "./providers/types";

export type FileType = "pdf" | "docx";

export type AnalyzeFields = {
  role: string;
  experience: string;
  domain: string;
  targetCompany: string;
  jobDescription: string;
};

export type AnalyzeInput = AnalyzeFields & {
  file: {
    bytes: Uint8Array;
    fileName: string;
    mimeType: string;
    fileType: FileType;
    size: number;
  };
};

export type ExtractedResume = {
  text: string;
  pageCount: number;
  pageCountEstimated: boolean;
  fileType: FileType;
  structuralHeadings: string[];
};

export type ContactChecks = {
  hasEmail: boolean;
  hasPhone: boolean;
  hasLinkedIn: boolean;
  hasGitHub: boolean;
};

export type SectionChecks = {
  hasExperience: boolean;
  hasEducation: boolean;
  hasSkills: boolean;
  hasProjects: boolean;
};

export type RepeatedStarterVerb = {
  verb: string;
  count: number;
};

export type JdKeywordBaseline = {
  tokens: string[];
  matchedTokens: string[];
  missingTokens: string[];
  overlapCount: number;
  coverage: number;
} | null;

export type DeterministicTelemetry = {
  wordCount: number;
  pageCountEstimate: number;
  bulletCount: number;
  avgBulletWordLength: number;
  contactChecks: ContactChecks;
  sectionChecks: SectionChecks;
  quantificationRate: number;
  weakVerbsFound: string[];
  clichesFound: string[];
  repeatedStarterVerbs: RepeatedStarterVerb[];
  jdKeywordBaseline: JdKeywordBaseline;
};

export type MockQuestionCategory = (typeof MOCK_QUESTION_CATEGORIES)[number];

/**
 * One interviewer question derived from the resume. `anchor` is a verbatim
 * quote from the resume for depth/metric/scope questions; for a `gap` question
 * it names the missing job-description requirement instead.
 */
export type MockQuestion = {
  question: string;
  category: MockQuestionCategory;
  anchor: string;
  why: string;
};

export type RubricScores = {
  keywordAlignment: number;
  impactQuantification: number;
  atsHygiene: number;
  clarityAndVerbs: number;
  visualScannability: number;
};

export type RecruiterSixSecondSkim = {
  topSignals: string[];
  scanFriction: string[];
  inferredLevel: string;
};

export type SkillEvidence = {
  skill: string;
  evidenceScore: number;
  evidenceQuote: string;
};

export type SkillDistributionCategory =
  | "Technical"
  | "Soft"
  | "Domain"
  | "Certifications";

export type SkillDistribution = {
  name: SkillDistributionCategory;
  value: number;
};

export type JdKeywordMatrix = {
  matched: string[];
  missingCritical: string[];
  missingNiceToHave: string[];
  semanticMatches: {
    jdTerm: string;
    resumeEvidence: string;
  }[];
};

export type Strength = {
  title: string;
  detail: string;
  quote: string;
};

export type MissingGap = {
  title: string;
  detail: string;
  impact: "high" | "medium" | "low";
  estimatedGain: number;
};

export type BulletRewrite = {
  original: string;
  rewritten: string;
  rationale: string;
};

export type AtsChecklistItem = {
  item: string;
  status: "pass" | "warn" | "fail";
  fix?: string;
};

export type AnalysisPayload = {
  rubricScores: RubricScores;
  scoreJustification: string;
  recruiterSixSecondSkim: RecruiterSixSecondSkim;
  skillsAnalysis: SkillEvidence[];
  skillDistribution: SkillDistribution[];
  jdKeywordMatrix: JdKeywordMatrix | null;
  strengths: Strength[];
  missing: MissingGap[];
  bulletRewrites: BulletRewrite[];
  atsChecklist: AtsChecklistItem[];
  /**
   * Optional because reports saved before this field existed are still stored
   * as-is. The model contract requires it; readers must default to an empty
   * array rather than assume presence.
   */
  mockQuestions?: MockQuestion[];
  /**
   * Server-owned annotation, never produced by the model. Records how many
   * generated questions were removed because the anchor could not be verified
   * against the document text.
   */
  questionMeta?: { dropped: number };
};

export type AnalyzeMeta = {
  role: string;
  experience: string;
  domain: string;
  targetCompany: string;
  hasJobDescription: boolean;
  fileName: string;
  fileType: FileType;
  analyzedAt: string;
  cached: boolean;
};

export type AnalyzeResponse = {
  meta: AnalyzeMeta;
  deterministic: DeterministicTelemetry;
  analysis: AnalysisPayload;
  score: number;
};

/**
 * Operational metadata for the model call. Numbers only — used by the internal
 * `/ops` dashboard and never exposed to the report UI.
 */
export type AnalysisTelemetry = {
  latencyMs: number | null;
  attempts: number;
  inputTokens: number | null;
  outputTokens: number | null;
  /** Questions discarded by the verbatim-anchor repair pass. Logged, not stored. */
  questionsDropped: number;
  /** Which provider produced the report (`google` or the configured fallback). */
  provider: ProviderId;
};

/**
 * Browser-persisted variant of a report. The uploaded file name is dropped
 * before anything reaches localStorage; derived evidence quotes are kept.
 */
export type StoredMeta = Omit<AnalyzeMeta, "fileName">;

export type StoredAnalysis = Omit<AnalyzeResponse, "meta"> & {
  meta: StoredMeta;
};

export type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "UNREADABLE_FILE"
  | "FILE_TOO_LARGE"
  | "UNSUPPORTED_FILE_TYPE"
  | "SCANNED_PDF"
  | "RATE_LIMITED"
  | "QUOTA_EXCEEDED"
  | "UNAUTHENTICATED"
  | "ANALYSIS_FAILED"
  | "SERVICE_BUSY"
  | "INTERNAL_ERROR";

export type ApiErrorBody = {
  error: string;
  code: ApiErrorCode;
  details?: Record<string, string>;
  retryAfter?: number;
};

export type HistoryEntry = {
  id: string;
  savedAt: string;
  label: string;
  isSample?: boolean;
  data: StoredAnalysis;
};
