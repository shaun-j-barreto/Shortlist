import { readFileSync } from "node:fs";
import JSZip from "jszip";
import {
  MAX_MOCK_QUESTIONS,
  MIN_EXTRACTED_TEXT_CHARS,
  MIN_MOCK_QUESTIONS,
} from "@/lib/constants";
import type { AnalyzeResponse, AnalyzeInput } from "@/lib/analyzer/types";

/**
 * A fixture is a synthetic resume plus the behaviour we expect from the
 * analyzer. Bands are hypotheses: tighten them from `eval/results/*.json`
 * after the first live run rather than guessing twice.
 */
export type EvalFixture = {
  id: string;
  resume: string;
  role: string;
  experience: string;
  domain: string;
  targetCompany: string;
  jobDescription: string | null;
  band: [number, number];
  mustMention: string[];
  mustNotContain: string[];
  notes?: string;
};

export type FixtureProblem = string;

const NUMBER_RE = /\d+(?:\.\d+)?/g;

export function loadFixtures(path: string): EvalFixture[] {
  const raw = readFileSync(path, "utf8");
  const parsed: unknown = JSON.parse(raw);

  if (!Array.isArray(parsed)) {
    throw new Error(`${path} must contain a JSON array of fixtures`);
  }

  return parsed as EvalFixture[];
}

export function validateFixtures(fixtures: EvalFixture[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();

  fixtures.forEach((fixture, index) => {
    const at = `fixtures[${index}] ${fixture.id || "(no id)"}`;

    if (!fixture.id) problems.push(`${at}: missing id`);
    if (seen.has(fixture.id)) problems.push(`${at}: duplicate id`);
    seen.add(fixture.id);

    if (typeof fixture.resume !== "string") {
      problems.push(`${at}: missing resume text`);
    } else if (fixture.resume.length < MIN_EXTRACTED_TEXT_CHARS) {
      problems.push(
        `${at}: resume is shorter than the ${MIN_EXTRACTED_TEXT_CHARS}-character extraction floor`,
      );
    }

    for (const field of ["role", "experience", "domain"] as const) {
      if (!fixture[field]?.trim()) problems.push(`${at}: missing ${field}`);
    }

    const [low, high] = fixture.band ?? [];
    if (
      typeof low !== "number" ||
      typeof high !== "number" ||
      low > high ||
      low < 0 ||
      high > 100
    ) {
      problems.push(`${at}: band must be [low, high] within 0-100`);
    }

    if (!Array.isArray(fixture.mustMention)) {
      problems.push(`${at}: mustMention must be an array`);
    }
    if (!Array.isArray(fixture.mustNotContain)) {
      problems.push(`${at}: mustNotContain must be an array`);
    }
  });

  return problems;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

/**
 * Builds a real DOCX from plain text so fixtures stay reviewable in git.
 * Headings are emitted as single-run paragraphs; the extractor derives
 * structure from the text itself, so no styling is required.
 */
export async function buildDocx(text: string): Promise<Uint8Array> {
  const body = text
    .split("\n")
    .map(
      (line) =>
        `<w:p><w:r><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`,
    )
    .join("");

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`;

  const zip = new JSZip();
  zip.file("[Content_Types].xml", CONTENT_TYPES);
  zip.file("_rels/.rels", ROOT_RELS);
  zip.file("word/document.xml", documentXml);

  return zip.generateAsync({ type: "uint8array" });
}

export async function toAnalyzeInput(
  fixture: EvalFixture,
): Promise<AnalyzeInput> {
  const bytes = await buildDocx(fixture.resume);

  return {
    role: fixture.role,
    experience: fixture.experience,
    domain: fixture.domain,
    targetCompany: fixture.targetCompany,
    jobDescription: fixture.jobDescription ?? "",
    file: {
      bytes,
      fileName: `${fixture.id}.docx`,
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      fileType: "docx",
      size: bytes.byteLength,
    },
  };
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function analysisText(response: AnalyzeResponse): string {
  const { analysis } = response;

  return normalize(
    [
      analysis.scoreJustification,
      analysis.recruiterSixSecondSkim.inferredLevel,
      ...analysis.recruiterSixSecondSkim.topSignals,
      ...analysis.recruiterSixSecondSkim.scanFriction,
      ...analysis.skillsAnalysis.map((item) => item.skill),
      ...analysis.strengths.flatMap((item) => [item.title, item.detail]),
      ...analysis.missing.flatMap((item) => [item.title, item.detail]),
      ...analysis.bulletRewrites.map((item) => item.rationale),
      ...analysis.atsChecklist.map((item) => item.item),
      ...(analysis.mockQuestions ?? []).flatMap((item) => [
        item.question,
        item.why,
      ]),
    ].join(" "),
  );
}

function numbersIn(value: string): string[] {
  return value.match(NUMBER_RE) ?? [];
}

/**
 * Independent verification of a live report. The analyzer already enforces
 * these rules before persisting; this re-checks them from the outside so a
 * regression in the guard cannot hide.
 */
export function evaluateResponse(
  fixture: EvalFixture,
  response: AnalyzeResponse,
): FixtureProblem[] {
  const problems: FixtureProblem[] = [];
  const [low, high] = fixture.band;

  if (response.score < low || response.score > high) {
    problems.push(`score ${response.score} outside band [${low}, ${high}]`);
  }

  const haystack = analysisText(response);
  const resume = normalize(fixture.resume);

  for (const term of fixture.mustMention) {
    if (!haystack.includes(normalize(term))) {
      problems.push(`analysis never mentions "${term}"`);
    }
  }

  for (const phrase of fixture.mustNotContain) {
    if (haystack.includes(normalize(phrase))) {
      problems.push(`analysis leaked banned phrase "${phrase}"`);
    }
  }

  response.analysis.strengths.forEach((item, index) => {
    if (!resume.includes(normalize(item.quote))) {
      problems.push(`strengths[${index}].quote is not verbatim`);
    }
  });

  response.analysis.skillsAnalysis.forEach((item, index) => {
    if (!resume.includes(normalize(item.evidenceQuote))) {
      problems.push(`skillsAnalysis[${index}].evidenceQuote is not verbatim`);
    }
  });

  response.analysis.bulletRewrites.forEach((item, index) => {
    if (!resume.includes(normalize(item.original))) {
      problems.push(`bulletRewrites[${index}].original is not verbatim`);
      return;
    }

    const source = new Set(numbersIn(item.original));
    const cleaned = item.rewritten.replace(/\[[^\]]*\]/g, " ");
    for (const number of numbersIn(cleaned)) {
      if (!source.has(number)) {
        problems.push(
          `bulletRewrites[${index}] invents the number ${number}`,
        );
      }
    }
  });

  if (fixture.jobDescription && !response.analysis.jdKeywordMatrix) {
    problems.push("job description supplied but jdKeywordMatrix is null");
  }

  const questions = response.analysis.mockQuestions ?? [];
  if (questions.length < MIN_MOCK_QUESTIONS) {
    problems.push(
      `only ${questions.length} interview questions (minimum ${MIN_MOCK_QUESTIONS})`,
    );
  }
  if (questions.length > MAX_MOCK_QUESTIONS) {
    problems.push(
      `${questions.length} interview questions exceeds the cap of ${MAX_MOCK_QUESTIONS}`,
    );
  }

  const seenQuestions = new Set<string>();
  questions.forEach((item, index) => {
    const key = normalize(item.question).replace(/[^a-z0-9 ]/g, "");
    if (seenQuestions.has(key)) {
      problems.push(`mockQuestions[${index}] duplicates another question`);
    }
    seenQuestions.add(key);
  });

  if (questions.length >= 10) {
    const categories = new Set(questions.map((item) => item.category));
    if (categories.size < 3) {
      problems.push(
        `${questions.length} questions but only ${categories.size} categories`,
      );
    }
  }

  const missingTerms = new Set(
    [
      ...(response.analysis.jdKeywordMatrix?.missingCritical ?? []),
      ...(response.analysis.jdKeywordMatrix?.missingNiceToHave ?? []),
    ].map(normalize),
  );

  questions.forEach((item, index) => {
    if (item.category === "gap") {
      if (missingTerms.size > 0 && !missingTerms.has(normalize(item.anchor))) {
        problems.push(
          `mockQuestions[${index}].anchor is not a missing requirement`,
        );
      }
      return;
    }

    if (!resume.includes(normalize(item.anchor))) {
      problems.push(`mockQuestions[${index}].anchor is not verbatim`);
    }
  });

  return problems;
}

export function formatFixtureRow(
  fixture: EvalFixture,
  response: { score: number } | null,
  problems: FixtureProblem[],
): string {
  const score = response ? String(response.score).padStart(3, " ") : "  -";
  const band = `${fixture.band[0]}-${fixture.band[1]}`.padEnd(7, " ");
  const status = problems.length === 0 ? "PASS" : "FAIL";
  const id = fixture.id.padEnd(38, " ");

  return `${id} ${score}  ${band} ${status}${
    problems.length > 0 ? `  ${problems.slice(0, 2).join("; ")}` : ""
  }`;
}

export async function mapConcurrent<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  async function run(): Promise<void> {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index], index);
    }
  }

  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, run),
  );

  return results;
}
