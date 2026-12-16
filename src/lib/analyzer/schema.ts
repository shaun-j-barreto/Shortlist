import { z } from "zod";
import {
  MAX_MOCK_QUESTIONS,
  MIN_MOCK_QUESTIONS,
  MOCK_QUESTION_CATEGORIES,
  SKILL_DISTRIBUTION_CATEGORIES,
} from "@/lib/constants";
import type { AnalysisPayload, SkillDistributionCategory } from "./types";

const plainText = (max: number) => z.string().trim().min(1).max(max);
const score = z.number().int().min(0).max(100);

export const rubricScoresSchema = z
  .object({
    keywordAlignment: score,
    impactQuantification: score,
    atsHygiene: score,
    clarityAndVerbs: score,
    visualScannability: score,
  })
  .strict();

export const recruiterSixSecondSkimSchema = z
  .object({
    topSignals: z.array(plainText(240)).length(3),
    scanFriction: z.array(plainText(240)).length(3),
    inferredLevel: plainText(80),
  })
  .strict();

export const skillEvidenceSchema = z
  .object({
    skill: plainText(80),
    evidenceScore: score,
    evidenceQuote: plainText(600),
  })
  .strict();

const CATEGORY_ALIASES: Record<string, SkillDistributionCategory> = {
  technical: "Technical",
  "technical skills": "Technical",
  "hard skills": "Technical",
  soft: "Soft",
  "soft skills": "Soft",
  domain: "Domain",
  "domain knowledge": "Domain",
  "industry knowledge": "Domain",
  industry: "Domain",
  certifications: "Certifications",
  certification: "Certifications",
  certificates: "Certifications",
};

const skillCategorySchema = z.preprocess((value) => {
  if (typeof value !== "string") return value;
  return CATEGORY_ALIASES[value.trim().toLowerCase()] ?? value.trim();
}, z.enum(SKILL_DISTRIBUTION_CATEGORIES));

export const skillDistributionItemSchema = z
  .object({
    name: skillCategorySchema,
    value: z.number().min(0).max(100),
  })
  .strict();

export const skillDistributionSchema = z
  .array(skillDistributionItemSchema)
  .length(4);

export const jdKeywordMatrixSchema = z
  .object({
    matched: z.array(plainText(120)).max(30),
    missingCritical: z.array(plainText(120)).max(30),
    missingNiceToHave: z.array(plainText(120)).max(30),
    semanticMatches: z
      .array(
        z
          .object({
            jdTerm: plainText(120),
            resumeEvidence: plainText(300),
          })
          .strict(),
      )
      .max(10),
  })
  .strict();

export const strengthSchema = z
  .object({
    title: plainText(120),
    detail: plainText(700),
    quote: plainText(600),
  })
  .strict();

export const missingGapSchema = z
  .object({
    title: plainText(120),
    detail: plainText(700),
    impact: z.enum(["high", "medium", "low"]),
    estimatedGain: z.number().int().min(0).max(25),
  })
  .strict();

export const bulletRewriteSchema = z
  .object({
    original: plainText(600),
    rewritten: plainText(600),
    rationale: plainText(300),
  })
  .strict();

export const atsChecklistItemSchema = z
  .object({
    item: plainText(160),
    status: z.enum(["pass", "warn", "fail"]),
    fix: z.preprocess(
      (value) => (value === null || value === "" ? undefined : value),
      plainText(300).optional(),
    ),
  })
  .strict();

export const mockQuestionSchema = z
  .object({
    question: plainText(240),
    category: z.enum(MOCK_QUESTION_CATEGORIES),
    anchor: plainText(400),
    why: plainText(180),
  })
  .strict();

export const analysisPayloadSchema = z
  .object({
    rubricScores: rubricScoresSchema,
    scoreJustification: plainText(700),
    recruiterSixSecondSkim: recruiterSixSecondSkimSchema,
    skillsAnalysis: z.array(skillEvidenceSchema).min(5).max(8),
    skillDistribution: skillDistributionSchema,
    jdKeywordMatrix: jdKeywordMatrixSchema
      .nullish()
      .transform((value) => value ?? null),
    strengths: z.array(strengthSchema).min(2).max(6),
    missing: z.array(missingGapSchema).min(2).max(8),
    bulletRewrites: z.array(bulletRewriteSchema).min(3).max(6),
    atsChecklist: z.array(atsChecklistItemSchema).min(4).max(12),
    mockQuestions: z
      .array(mockQuestionSchema)
      .min(MIN_MOCK_QUESTIONS)
      .max(MAX_MOCK_QUESTIONS),
  })
  .strict();

export type ParsedAnalysisPayload = z.infer<typeof analysisPayloadSchema>;
export type ParsedAnalysisPayloadCheck =
  ParsedAnalysisPayload extends AnalysisPayload ? true : never;

const geminiObject = (
  properties: Record<string, unknown>,
  required: string[],
) => ({
  type: "object",
  properties,
  required,
});

/**
 * Gemini's constrained decoder rejects schemas with too many states: array
 * length bounds, numeric bounds, and nullable unions all inflate the state
 * space. This schema therefore keeps only structure and types. The strict Zod
 * contract in `analysisPayloadSchema` remains the source of truth for limits,
 * enums, and counts.
 */
const geminiStringArray = () => ({
  type: "array",
  items: { type: "string" },
});

const geminiScore = { type: "integer" } as const;

export const geminiResponseJsonSchema = geminiObject(
  {
    rubricScores: geminiObject(
      {
        keywordAlignment: geminiScore,
        impactQuantification: geminiScore,
        atsHygiene: geminiScore,
        clarityAndVerbs: geminiScore,
        visualScannability: geminiScore,
      },
      [
        "keywordAlignment",
        "impactQuantification",
        "atsHygiene",
        "clarityAndVerbs",
        "visualScannability",
      ],
    ),
    scoreJustification: { type: "string" },
    recruiterSixSecondSkim: geminiObject(
      {
        topSignals: geminiStringArray(),
        scanFriction: geminiStringArray(),
        inferredLevel: { type: "string" },
      },
      ["topSignals", "scanFriction", "inferredLevel"],
    ),
    skillsAnalysis: {
      type: "array",
      items: geminiObject(
        {
          skill: { type: "string" },
          evidenceScore: geminiScore,
          evidenceQuote: { type: "string" },
        },
        ["skill", "evidenceScore", "evidenceQuote"],
      ),
    },
    skillDistribution: {
      type: "array",
      items: geminiObject(
        {
          name: { type: "string" },
          value: { type: "number" },
        },
        ["name", "value"],
      ),
    },
    jdKeywordMatrix: geminiObject(
      {
        matched: geminiStringArray(),
        missingCritical: geminiStringArray(),
        missingNiceToHave: geminiStringArray(),
        semanticMatches: {
          type: "array",
          items: geminiObject(
            {
              jdTerm: { type: "string" },
              resumeEvidence: { type: "string" },
            },
            ["jdTerm", "resumeEvidence"],
          ),
        },
      },
      ["matched", "missingCritical", "missingNiceToHave", "semanticMatches"],
    ),
    strengths: {
      type: "array",
      items: geminiObject(
        {
          title: { type: "string" },
          detail: { type: "string" },
          quote: { type: "string" },
        },
        ["title", "detail", "quote"],
      ),
    },
    missing: {
      type: "array",
      items: geminiObject(
        {
          title: { type: "string" },
          detail: { type: "string" },
          impact: { type: "string", enum: ["high", "medium", "low"] },
          estimatedGain: { type: "integer" },
        },
        ["title", "detail", "impact", "estimatedGain"],
      ),
    },
    bulletRewrites: {
      type: "array",
      items: geminiObject(
        {
          original: { type: "string" },
          rewritten: { type: "string" },
          rationale: { type: "string" },
        },
        ["original", "rewritten", "rationale"],
      ),
    },
    atsChecklist: {
      type: "array",
      items: geminiObject(
        {
          item: { type: "string" },
          status: { type: "string", enum: ["pass", "warn", "fail"] },
          fix: { type: "string" },
        },
        ["item", "status"],
      ),
    },
    mockQuestions: {
      type: "array",
      items: geminiObject(
        {
          question: { type: "string" },
          category: {
            type: "string",
            enum: [
              "metric",
              "mechanism",
              "scope",
              "depth",
              "timeline",
              "seniority",
              "gap",
            ],
          },
          anchor: { type: "string" },
          why: { type: "string" },
        },
        ["question", "category", "anchor", "why"],
      ),
    },
  },
  [
    "rubricScores",
    "scoreJustification",
    "recruiterSixSecondSkim",
    "skillsAnalysis",
    "skillDistribution",
    "jdKeywordMatrix",
    "strengths",
    "missing",
    "bulletRewrites",
    "atsChecklist",
    "mockQuestions",
  ],
);
