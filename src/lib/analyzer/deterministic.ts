import type {
  ContactChecks,
  DeterministicTelemetry,
  JdKeywordBaseline,
  RepeatedStarterVerb,
  SectionChecks,
} from "./types";

const WEAK_VERBS = [
  "responsible for",
  "worked on",
  "helped with",
  "assisted",
  "involved in",
  "participated in",
  "duties included",
  "tasked with",
  "handled",
  "supported",
] as const;

const CLICHES = [
  "team player",
  "passionate",
  "hardworking",
  "detail-oriented",
  "go-getter",
  "think outside the box",
  "results-driven",
  "self-starter",
  "dynamic",
  "synergy",
] as const;

const EXPLICIT_BULLET_RE = /^\s*(?:[•▪◦‣·*\-–—]|\d+[.)])\s+(.+)$/;
const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.-]+/i;
const PHONE_RE =
  /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?)?\d{3,5}[\s.-]\d{3,5}(?:[\s.-]\d{2,4})?|\b\d{10}\b/;
const LINKEDIN_RE = /linkedin\.com\/(?:in|pub)\//i;
const GITHUB_RE = /github\.com\/[a-z0-9_.-]+/i;

/**
 * Quantification means a measurable outcome, not merely a digit. Four-digit
 * years and version numbers are stripped first: "Migrated in 2023" and
 * "Upgraded to React 18" carry no performance signal.
 */
const YEAR_RE = /\b(?:19|20)\d{2}\b/g;
const VERSION_RE = /\bv?\d+\.\d+(?:\.\d+)*\b/gi;
const QUANT_RE =
  /(?:\d[\d,.]*\s*%|\$\s?\d|\d[\d,.]*\s*(?:k|m|bn|million|billion|thousand)\b|\b\d+(?:\.\d+)?\s*(?:ms|secs?|seconds?|mins?|minutes?|hrs?|hours?|days?|weeks?|months?|years?|users?|customers?|clients?|requests?|records?|transactions?|points?|tickets?|engineers?|teams?|people)\b)/i;

function isQuantified(bullet: string): boolean {
  const stripped = bullet.replace(YEAR_RE, " ").replace(VERSION_RE, " ");
  return QUANT_RE.test(stripped);
}

const EXPERIENCE_HEADINGS = [
  /^(work\s+)?experience\b/i,
  /^professional experience\b/i,
  /^employment( history)?\b/i,
  /^work history\b/i,
];
const EDUCATION_HEADINGS = [/^education\b/i, /^academic background\b/i];
const SKILLS_HEADINGS = [
  /^skills\b/i,
  /^technical skills\b/i,
  /^core competencies\b/i,
  /^technologies\b/i,
];
const PROJECT_HEADINGS = [
  /^projects?\b/i,
  /^selected projects\b/i,
  /^personal projects\b/i,
  /^key projects\b/i,
];

const NON_VERB_STARTS = new Set([
  "the",
  "a",
  "an",
  "and",
  "with",
  "for",
  "to",
  "in",
  "on",
  "at",
  "by",
  "of",
  "using",
  "across",
  "from",
  "as",
  "that",
  "this",
  "which",
  "while",
  "during",
  "after",
  "before",
  "over",
  "under",
  "through",
  "via",
  "per",
]);

const JD_STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "you",
  "your",
  "our",
  "their",
  "they",
  "them",
  "this",
  "that",
  "these",
  "those",
  "will",
  "have",
  "has",
  "had",
  "are",
  "is",
  "was",
  "were",
  "be",
  "been",
  "being",
  "to",
  "of",
  "in",
  "on",
  "or",
  "as",
  "at",
  "by",
  "an",
  "a",
  "it",
  "we",
  "us",
  "who",
  "what",
  "when",
  "where",
  "why",
  "how",
  "all",
  "any",
  "can",
  "may",
  "must",
  "should",
  "would",
  "could",
  "not",
  "no",
  "yes",
  "more",
  "most",
  "other",
  "such",
  "than",
  "then",
  "there",
  "through",
  "under",
  "using",
  "use",
  "used",
  "including",
  "include",
  "includes",
  "well",
  "also",
  "about",
  "into",
  "over",
  "across",
  "within",
  "without",
  "per",
  "etc",
  "e.g",
  "i.e",
  "new",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "remote",
  "hybrid",
  "onsite",
  "full-time",
  "part-time",
  "contract",
  "intern",
  "internship",
  "senior",
  "junior",
  "mid",
  "level",
  "levels",
  "position",
  "positions",
  "candidate",
  "candidates",
  "applicant",
  "applicants",
  "opportunity",
  "opportunities",
  "benefits",
  "salary",
  "compensation",
  "equal",
  "employer",
  "employment",
  "background",
  "check",
  "authorized",
  "authorization",
  "visa",
  "sponsorship",
  "office",
  "offices",
  "location",
  "locations",
  "city",
  "state",
  "country",
  "time",
  "part",
  "plus",
  "bonus",
  "nice",
  "role",
  "roles",
  "job",
  "jobs",
  "team",
  "teams",
  "people",
  "person",
  "company",
  "companies",
  "work",
  "working",
  "works",
  "experience",
  "experiences",
  "year",
  "years",
  "month",
  "months",
  "day",
  "days",
  "week",
  "weeks",
  "responsibility",
  "responsibilities",
  "requirement",
  "requirements",
  "preferred",
  "required",
  "requirements",
  "qualification",
  "qualifications",
  "ability",
  "abilities",
  "strong",
  "excellent",
  "good",
  "great",
  "high",
  "low",
  "best",
  "fast",
  "paced",
  "dynamic",
  "innovative",
  "passionate",
  "driven",
  "motivated",
  "self",
  "starter",
  "player",
]);

function roundOne(value: number): number {
  return Math.round(value * 10) / 10;
}

function roundPercent(value: number): number {
  return Math.round(value);
}

function hasSectionHeading(text: string, patterns: RegExp[]): boolean {
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (trimmed.length === 0 || trimmed.length > 80) continue;
    if (patterns.some((pattern) => pattern.test(trimmed))) return true;
  }
  return false;
}

function fallbackBullets(text: string): string[] {
  const candidates = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => {
      if (line.length < 30 || line.length > 400) return false;
      if (EMAIL_RE.test(line) || PHONE_RE.test(line)) return false;
      if (/https?:\/\/|linkedin\.com|github\.com/i.test(line)) return false;
      if (
        EXPERIENCE_HEADINGS.some((pattern) => pattern.test(line)) ||
        EDUCATION_HEADINGS.some((pattern) => pattern.test(line)) ||
        SKILLS_HEADINGS.some((pattern) => pattern.test(line)) ||
        PROJECT_HEADINGS.some((pattern) => pattern.test(line))
      ) {
        return false;
      }
      if (line.endsWith(":")) return false;
      if (line === line.toUpperCase()) return false;
      return /^[A-Z]/.test(line);
    });

  if (candidates.length >= 3) return candidates;

  return text
    .split(/[.!?]\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length >= 40 && sentence.length <= 300);
}

export function extractBullets(text: string): string[] {
  const explicit: string[] = [];

  for (const line of text.split("\n")) {
    const match = line.match(EXPLICIT_BULLET_RE);
    if (match?.[1]) explicit.push(match[1].trim());
  }

  const bullets = explicit.length >= 3 ? explicit : fallbackBullets(text);
  return bullets.filter((bullet) => bullet.length > 0);
}

export function computeQuantificationRate(bullets: string[]): number {
  if (bullets.length === 0) return 0;
  const quantified = bullets.filter((bullet) => isQuantified(bullet)).length;
  return roundPercent((quantified / bullets.length) * 100);
}

export function findWeakVerbs(text: string): string[] {
  const normalized = text.toLowerCase();
  return WEAK_VERBS.filter((phrase) => normalized.includes(phrase));
}

export function findCliches(text: string): string[] {
  const normalized = text.toLowerCase();
  return CLICHES.filter((phrase) => normalized.includes(phrase));
}

export function findRepeatedStarterVerbs(
  bullets: string[],
): RepeatedStarterVerb[] {
  const counts = new Map<string, number>();

  for (const bullet of bullets) {
    const firstWord = bullet
      .trim()
      .split(/\s+/)[0]
      ?.toLowerCase()
      .replace(/[^a-z0-9+#.-]/g, "");
    if (!firstWord || firstWord.length < 2) continue;
    if (NON_VERB_STARTS.has(firstWord)) continue;
    counts.set(firstWord, (counts.get(firstWord) ?? 0) + 1);
  }

  return [...counts.entries()]
    .filter(([, count]) => count >= 3)
    .map(([verb, count]) => ({ verb, count }))
    .sort((a, b) => b.count - a.count || a.verb.localeCompare(b.verb));
}

export function computeContactChecks(text: string): ContactChecks {
  return {
    hasEmail: EMAIL_RE.test(text),
    hasPhone: PHONE_RE.test(text),
    hasLinkedIn: LINKEDIN_RE.test(text),
    hasGitHub: GITHUB_RE.test(text),
  };
}

export function computeSectionChecks(text: string): SectionChecks {
  return {
    hasExperience: hasSectionHeading(text, EXPERIENCE_HEADINGS),
    hasEducation: hasSectionHeading(text, EDUCATION_HEADINGS),
    hasSkills: hasSectionHeading(text, SKILLS_HEADINGS),
    hasProjects: hasSectionHeading(text, PROJECT_HEADINGS),
  };
}

function tokenize(value: string): string[] {
  const rawTokens = value
    .toLowerCase()
    .replace(/[\r\n]+/g, " ")
    .replace(/[^a-z0-9+#./\-\s]/g, " ")
    .split(/\s+/);

  const tokens: string[] = [];
  for (const rawToken of rawTokens) {
    const token = rawToken.replace(/^[.\-]+|[.\-]+$/g, "");
    if (token.length < 2) continue;
    if (JD_STOPWORDS.has(token)) continue;
    tokens.push(token);
  }

  return [...new Set(tokens)];
}

export function computeJdKeywordBaseline(
  resumeText: string,
  jobDescription: string,
): JdKeywordBaseline {
  const trimmedJd = jobDescription.trim();
  if (trimmedJd.length === 0) return null;

  const jdTokens = tokenize(trimmedJd);
  if (jdTokens.length === 0) {
    return {
      tokens: [],
      matchedTokens: [],
      missingTokens: [],
      overlapCount: 0,
      coverage: 0,
    };
  }

  const resumeTokens = new Set(tokenize(resumeText));
  const matchedTokens = jdTokens.filter((token) => resumeTokens.has(token));
  const missingTokens = jdTokens.filter((token) => !resumeTokens.has(token));

  return {
    tokens: jdTokens,
    matchedTokens,
    missingTokens,
    overlapCount: matchedTokens.length,
    coverage: roundPercent((matchedTokens.length / jdTokens.length) * 100),
  };
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed.length === 0 ? 0 : trimmed.split(/\s+/).length;
}

export type DeterministicInput = {
  text: string;
  pageCount: number;
  jobDescription: string;
};

export function computeDeterministic(
  input: DeterministicInput,
): DeterministicTelemetry {
  const bullets = extractBullets(input.text);
  const wordCount = countWords(input.text);
  const totalBulletWords = bullets.reduce(
    (sum, bullet) => sum + countWords(bullet),
    0,
  );

  return {
    wordCount,
    pageCountEstimate: Math.max(
      1,
      input.pageCount || Math.ceil(wordCount / 500),
    ),
    bulletCount: bullets.length,
    avgBulletWordLength:
      bullets.length === 0 ? 0 : roundOne(totalBulletWords / bullets.length),
    contactChecks: computeContactChecks(input.text),
    sectionChecks: computeSectionChecks(input.text),
    quantificationRate: computeQuantificationRate(bullets),
    weakVerbsFound: findWeakVerbs(input.text),
    clichesFound: findCliches(input.text),
    repeatedStarterVerbs: findRepeatedStarterVerbs(bullets),
    jdKeywordBaseline: computeJdKeywordBaseline(
      input.text,
      input.jobDescription,
    ),
  };
}
