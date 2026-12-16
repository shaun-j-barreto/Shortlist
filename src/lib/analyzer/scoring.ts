import {
  RUBRIC_WEIGHTS_WITH_JD,
  RUBRIC_WEIGHTS_WITHOUT_JD,
  SKILL_DISTRIBUTION_CATEGORIES,
} from "@/lib/constants";
import type {
  DeterministicTelemetry,
  RubricScores,
  SkillDistribution,
  SkillDistributionCategory,
} from "./types";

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

export function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function safeScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

export function computeAtsHygieneCap(
  deterministic: DeterministicTelemetry,
): number {
  let cap = 100;

  if (deterministic.wordCount < 80) cap = Math.min(cap, 45);
  else if (deterministic.wordCount < 150) cap = Math.min(cap, 65);

  if (deterministic.bulletCount < 3) cap = Math.min(cap, 65);

  if (!deterministic.contactChecks.hasEmail) cap = Math.min(cap, 70);
  if (!deterministic.contactChecks.hasPhone) cap = Math.min(cap, 82);

  if (!deterministic.sectionChecks.hasExperience) cap = Math.min(cap, 55);
  if (!deterministic.sectionChecks.hasEducation) cap = Math.min(cap, 78);
  if (!deterministic.sectionChecks.hasSkills) cap = Math.min(cap, 75);
  if (!deterministic.sectionChecks.hasProjects) cap = Math.min(cap, 88);

  if (deterministic.quantificationRate < 20) cap = Math.min(cap, 85);
  if (deterministic.weakVerbsFound.length > 0) cap = Math.min(cap, 88);
  if (deterministic.clichesFound.length > 0) cap = Math.min(cap, 90);

  return cap;
}

export type ScoreOptions = {
  hasJobDescription: boolean;
  deterministic: DeterministicTelemetry;
};

export function computeScore(
  rubric: RubricScores,
  options: ScoreOptions,
): number {
  const weights = options.hasJobDescription
    ? RUBRIC_WEIGHTS_WITH_JD
    : RUBRIC_WEIGHTS_WITHOUT_JD;

  const atsHygiene = Math.min(
    safeScore(rubric.atsHygiene),
    computeAtsHygieneCap(options.deterministic),
  );

  const weighted =
    safeScore(rubric.keywordAlignment) * weights.keywordAlignment +
    safeScore(rubric.impactQuantification) * weights.impactQuantification +
    atsHygiene * weights.atsHygiene +
    safeScore(rubric.clarityAndVerbs) * weights.clarityAndVerbs +
    safeScore(rubric.visualScannability) * weights.visualScannability;

  return clampScore(weighted);
}

function normalizeCategory(value: string): SkillDistributionCategory | null {
  return CATEGORY_ALIASES[value.trim().toLowerCase()] ?? null;
}

export function normalizeSkillDistribution(
  items: { name: string; value: number }[],
): SkillDistribution[] {
  const totals = new Map<SkillDistributionCategory, number>();
  for (const category of SKILL_DISTRIBUTION_CATEGORIES) totals.set(category, 0);

  for (const item of items) {
    const category = normalizeCategory(item.name);
    if (!category) continue;
    const value = Number.isFinite(item.value) ? Math.max(0, item.value) : 0;
    totals.set(category, (totals.get(category) ?? 0) + value);
  }

  const total = [...totals.values()].reduce((sum, value) => sum + value, 0);
  if (total <= 0) {
    return SKILL_DISTRIBUTION_CATEGORIES.map((name) => ({ name, value: 25 }));
  }

  const exact = SKILL_DISTRIBUTION_CATEGORIES.map(
    (name) => ((totals.get(name) ?? 0) / total) * 100,
  );
  const rounded = exact.map((value) => Math.floor(value));
  let remainder = 100 - rounded.reduce((sum, value) => sum + value, 0);

  const fractions = exact
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction);

  let cursor = 0;
  while (remainder > 0 && fractions.length > 0) {
    const target = fractions[cursor % fractions.length];
    if (target) rounded[target.index] = (rounded[target.index] ?? 0) + 1;
    remainder -= 1;
    cursor += 1;
  }

  return SKILL_DISTRIBUTION_CATEGORIES.map((name, index) => ({
    name,
    value: rounded[index] ?? 0,
  }));
}

export function projectScoreRange(
  score: number,
  gains: number[],
): { low: number; high: number } {
  const totalGain = gains
    .filter((gain) => Number.isFinite(gain) && gain > 0)
    .reduce((sum, gain) => sum + gain, 0);

  const start = clampScore(score);
  const low = clampScore(start + Math.round(totalGain * 0.85));
  const high = Math.max(low, clampScore(start + Math.round(totalGain * 1.1)));

  return { low, high };
}
