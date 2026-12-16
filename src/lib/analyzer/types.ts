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
