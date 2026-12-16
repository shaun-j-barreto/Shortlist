import type { StoredAnalysis } from "./types";

export type RequirementStatus = "proved" | "claimed" | "missing";

export type RequirementNode = {
  id: string;
  label: string;
  status: RequirementStatus;
  skillId: string | null;
};

export type SkillNode = {
  id: string;
  label: string;
  score: number;
  quote: string;
};

export type CoverageEdge = {
  requirementId: string;
  skillId: string;
};

export type CoverageSummary = {
  requirementCount: number;
  provedCount: number;
  claimedCount: number;
  missingCount: number;
  coveragePercent: number;
  strongestSkill: string | null;
};

export type EvidenceMap = {
  /** False when the report has no job description to measure coverage against. */
  available: boolean;
  requirements: RequirementNode[];
  skills: SkillNode[];
  edges: CoverageEdge[];
  summary: CoverageSummary;
};

const EMPTY_SUMMARY: CoverageSummary = {
  requirementCount: 0,
  provedCount: 0,
  claimedCount: 0,
  missingCount: 0,
  coveragePercent: 0,
  strongestSkill: null,
};

function norm(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function uniqueBy(
  values: string[],
  key: (value: string) => string = norm,
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of values) {
    const trimmed = value.trim();
    if (trimmed.length === 0) continue;
    const normalized = key(trimmed);
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(trimmed);
  }

  return result;
}

/**
 * Builds the coverage map from stored analysis JSON only. No model call, no
 * resume text, no database access — the same report always produces the same
 * graph, which is what makes it testable.
 *
 * Three states, each backed by a rule:
 * - proved  : the requirement appears in the JD matrix and a verbatim evidence
 *             quote contains it.
 * - claimed : matched in the matrix, but no quote contains it.
 * - missing : listed as a missing requirement.
 */
export function buildEvidenceMap(data: StoredAnalysis): EvidenceMap {
  const matrix = data.analysis.jdKeywordMatrix;

  if (!matrix) {
    return {
      available: false,
      requirements: [],
      skills: [],
      edges: [],
      summary: EMPTY_SUMMARY,
    };
  }

  const skills: SkillNode[] = uniqueBy(
    data.analysis.skillsAnalysis.map((item) => item.skill),
  )
    .map((label) => {
      const match = data.analysis.skillsAnalysis.find(
        (item) => norm(item.skill) === norm(label),
      );
      return {
        id: `skill:${norm(label)}`,
        label,
        score: match?.evidenceScore ?? 0,
        quote: match?.evidenceQuote ?? "",
      };
    })
    .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));

  const matched = uniqueBy(matrix.matched);
  const missing = uniqueBy([
    ...matrix.missingCritical,
    ...matrix.missingNiceToHave,
  ]).filter(
    (term) => !matched.some((candidate) => norm(candidate) === norm(term)),
  );

  const edges: CoverageEdge[] = [];
  const requirements: RequirementNode[] = [];

  for (const term of matched) {
    const needle = norm(term);
    // A skill is the unit of evidence: either its name is the requirement, or
    // a verbatim quote contains it. Both mean the resume can answer for it.
    const skill = skills.find(
      (candidate) =>
        norm(candidate.label).includes(needle) ||
        norm(candidate.quote).includes(needle),
    );

    requirements.push({
      id: `req:${norm(term)}`,
      label: term,
      status: skill ? "proved" : "claimed",
      skillId: skill?.id ?? null,
    });

    if (skill) {
      edges.push({ requirementId: `req:${norm(term)}`, skillId: skill.id });
    }
  }

  for (const term of missing) {
    requirements.push({
      id: `req:${norm(term)}`,
      label: term,
      status: "missing",
      skillId: null,
    });
  }

  // Proved first, then claimed, then absent — reading order matches priority.
  const order: Record<RequirementStatus, number> = {
    proved: 0,
    claimed: 1,
    missing: 2,
  };

  requirements.sort(
    (a, b) =>
      order[a.status] - order[b.status] || a.label.localeCompare(b.label),
  );

  const provedCount = requirements.filter(
    (item) => item.status === "proved",
  ).length;
  const claimedCount = requirements.filter(
    (item) => item.status === "claimed",
  ).length;
  const missingCount = requirements.filter(
    (item) => item.status === "missing",
  ).length;
  const total = requirements.length;

  return {
    available: true,
    requirements,
    skills,
    edges,
    summary: {
      requirementCount: total,
      provedCount,
      claimedCount,
      missingCount,
      coveragePercent: total === 0 ? 0 : Math.round((provedCount / total) * 100),
      strongestSkill: skills[0]?.label ?? null,
    },
  };
}
