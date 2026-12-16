import {
  analysisPayloadSchema,
  type ParsedAnalysisPayload,
} from "./schema";
import { computeDeterministic } from "./deterministic";
import { extractResume } from "./extract";
import { generateAnalysis } from "./gemini";
import { logEvent } from "./log";
import {
  computeScore,
  normalizeSkillDistribution,
} from "./scoring";
import type {
  AnalysisPayload,
  AnalysisTelemetry,
  AnalyzeInput,
  AnalyzeResponse,
} from "./types";

function normalizeAnalysis(
  payload: ParsedAnalysisPayload,
): AnalysisPayload {
  return {
    ...payload,
    skillDistribution: normalizeSkillDistribution(payload.skillDistribution),
  };
}

export type AnalysisResult = {
  response: AnalyzeResponse;
  telemetry: AnalysisTelemetry;
};

export async function analyzeResume(
  input: AnalyzeInput,
): Promise<AnalysisResult> {
  const extracted = await extractResume(input);
  const deterministic = computeDeterministic({
    text: extracted.text,
    pageCount: extracted.pageCount,
    jobDescription: input.jobDescription,
  });

  const startedAt = Date.now();
  const generated = await generateAnalysis({
    input,
    extracted,
    deterministic,
  });
  const latencyMs = Date.now() - startedAt;

  const parsed = analysisPayloadSchema.parse(generated.payload);
  const analysis = normalizeAnalysis(parsed);
  const hasJobDescription = input.jobDescription.trim().length > 0;
  const score = computeScore(analysis.rubricScores, {
    hasJobDescription,
    deterministic,
  });

  const telemetry: AnalysisTelemetry = {
    latencyMs,
    attempts: generated.attempts,
    inputTokens: generated.inputTokens,
    outputTokens: generated.outputTokens,
  };

  logEvent("analysis_completed", {
    fileType: extracted.fileType,
    pageCount: extracted.pageCount,
    wordCount: deterministic.wordCount,
    hasJobDescription,
    score,
    latencyMs,
    attempts: telemetry.attempts,
    inputTokens: telemetry.inputTokens,
    outputTokens: telemetry.outputTokens,
  });

  return {
    response: {
      meta: {
        role: input.role,
        experience: input.experience,
        domain: input.domain,
        targetCompany: input.targetCompany,
        hasJobDescription,
        fileName: input.file.fileName,
        fileType: extracted.fileType,
        analyzedAt: new Date().toISOString(),
        cached: false,
      },
      deterministic,
      analysis,
      score,
    },
    telemetry,
  };
}
