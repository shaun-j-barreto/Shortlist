import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { computeDeterministic } from "@/lib/analyzer/deterministic";
import { extractResume } from "@/lib/analyzer/extract";
import { analyzeResume } from "@/lib/analyzer";
import {
  formatFixtureRow,
  loadFixtures,
  mapConcurrent,
  toAnalyzeInput,
  validateFixtures,
  type EvalFixture,
} from "./lib";

const FIXTURES = resolve(process.cwd(), "eval/fixtures/resumes.json");
const RESULTS_DIR = resolve(process.cwd(), "eval/results");
const CONCURRENCY = 2;

type RunOptions = {
  dryRun: boolean;
  only: string | null;
  out: string | null;
  fallback: boolean;
};

function parseArgs(argv: string[]): RunOptions {
  const only = argv.find((arg) => arg.startsWith("--only="));
  const out = argv.find((arg) => arg.startsWith("--out="));
  const provider = argv.find((arg) => arg.startsWith("--provider="));

  return {
    dryRun: argv.includes("--dry-run"),
    only: only ? only.slice("--only=".length) : null,
    out: out ? out.slice("--out=".length) : null,
    fallback: provider === "--provider=fallback",
  };
}

type Row = {
  fixture: EvalFixture;
  score: number | null;
  latencyMs: number | null;
  attempts: number | null;
  problems: string[];
};

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Offline run: builds each fixture into a real DOCX, extracts it through the
 * production parser, and computes deterministic telemetry. No model call, no
 * API key, no cost. This is the mode CI can run on every PR.
 */
async function dryRun(fixture: EvalFixture): Promise<Row> {
  const input = await toAnalyzeInput(fixture);
  const extracted = await extractResume(input);
  const deterministic = computeDeterministic({
    text: extracted.text,
    pageCount: extracted.pageCount,
    jobDescription: input.jobDescription,
  });

  const problems: string[] = [];

  if (!extracted.text.includes(fixture.resume.split("\n")[0] ?? "")) {
    problems.push("extracted text lost the resume header");
  }

  if (deterministic.wordCount < 60) {
    problems.push(`extracted only ${deterministic.wordCount} words`);
  }

  if (input.jobDescription.trim().length > 0 && !deterministic.jdKeywordBaseline) {
    problems.push("job description produced no keyword overlap telemetry");
  }

  return {
    fixture,
    score: null,
    latencyMs: null,
    attempts: null,
    problems,
  };
}

async function liveRun(
  fixture: EvalFixture,
  options: RunOptions,
): Promise<Row> {
  const input = await toAnalyzeInput(fixture);
  const startedAt = Date.now();

  try {
    const { response, telemetry } = await analyzeResume(input, {
      fallbackOnly: options.fallback,
    });
    const { evaluateResponse } = await import("./lib");

    return {
      fixture,
      score: response.score,
      latencyMs: Date.now() - startedAt,
      attempts: telemetry.attempts,
      problems: evaluateResponse(fixture, response),
    };
  } catch (error) {
    return {
      fixture,
      score: null,
      latencyMs: Date.now() - startedAt,
      attempts: null,
      problems: [
        `analysis failed: ${error instanceof Error ? error.name : "unknown error"}`,
      ],
    };
  }
}

function writeResults(rows: Row[], options: RunOptions): string {
  const path =
    options.out ??
    resolve(RESULTS_DIR, `${today()}${options.dryRun ? "-dry-run" : ""}.json`);

  mkdirSync(dirname(path), { recursive: true });

  const payload = {
    mode: options.dryRun ? "dry-run" : "live",
    provider: options.fallback ? "fallback" : "primary",
    generatedAt: new Date().toISOString(),
    fixtures: rows.map((row) => ({
      id: row.fixture.id,
      band: row.fixture.band,
      score: row.score,
      latencyMs: row.latencyMs,
      attempts: row.attempts,
      status: row.problems.length === 0 ? "pass" : "fail",
      problems: row.problems,
    })),
  };

  writeFileSync(path, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  return path;
}

function summarize(rows: Row[]): {
  passed: number;
  failed: number;
  mean: number | null;
} {
  const passed = rows.filter((row) => row.problems.length === 0).length;
  const scores = rows
    .map((row) => row.score)
    .filter((score): score is number => typeof score === "number");

  return {
    passed,
    failed: rows.length - passed,
    mean:
      scores.length === 0
        ? null
        : Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length),
  };
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const fixtures = loadFixtures(FIXTURES);

  const problems = validateFixtures(fixtures);
  if (problems.length > 0) {
    console.error("Fixture validation failed:");
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exitCode = 1;
    return;
  }

  const selected = options.only
    ? fixtures.filter((fixture) => fixture.id === options.only)
    : fixtures;

  if (selected.length === 0) {
    console.error(`No fixture matched --only=${options.only ?? ""}`);
    process.exitCode = 1;
    return;
  }

  if (!options.dryRun) {
    if (options.fallback && !process.env.TOKENROUTER_API_KEY) {
      console.error(
        "TOKENROUTER_API_KEY is not set, so --provider=fallback cannot run.",
      );
      process.exitCode = 1;
      return;
    }

    if (!options.fallback && !process.env.GEMINI_API_KEY) {
      console.error(
        "GEMINI_API_KEY is not set. Run `npm run eval -- --dry-run` for the offline check.",
      );
      process.exitCode = 1;
      return;
    }
  }

  console.log(
    `\n${options.dryRun ? "Dry run" : options.fallback ? "Live eval (fallback provider)" : "Live eval"} · ${selected.length} fixtures · concurrency ${CONCURRENCY}\n`,
  );

  const rows = await mapConcurrent(selected, CONCURRENCY, (fixture) =>
    options.dryRun ? dryRun(fixture) : liveRun(fixture, options),
  );

  for (const row of rows) {
    console.log(
      formatFixtureRow(
        row.fixture,
        row.score === null ? null : { score: row.score },
        row.problems,
      ),
    );
  }

  const summary = summarize(rows);
  const path = writeResults(rows, options);

  console.log(
    `\n${summary.passed} passed · ${summary.failed} failed${summary.mean === null ? "" : ` · mean score ${summary.mean}`}`,
  );
  console.log(`Results written to ${path}\n`);

  if (summary.failed > 0) process.exitCode = 1;
}

void main();
