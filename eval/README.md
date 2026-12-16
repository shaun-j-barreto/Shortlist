# Evaluation harness

The golden set answers one question: **did that prompt change help or hurt?**

`npm run eval` runs every fixture through `analyzeResume()` in-process — no HTTP,
no auth, no database — and fails the run if a report breaks a guard.

## Modes

```bash
npm run eval -- --dry-run          # offline: fixtures → DOCX → extract → deterministic
npm run eval                       # live: adds the model call (needs GEMINI_API_KEY)
npm run eval -- --only=newgrad-swe # a single fixture
npm run eval -- --out=/tmp/e.json  # custom results path
```

The dry run is the mode CI can run on every pull request: it proves each fixture
is long enough to pass the extraction floor, that the DOCX builder produces a
file the production parser accepts, and that job-description telemetry appears
when a JD is supplied. It costs nothing and needs no secret.

The live run writes `eval/results/<date>.json` with the score, latency, retry
count, and failures for every fixture.

## Fixtures

Fixtures live in one reviewable file — `eval/fixtures/resumes.json` — with resume
text inline rather than binary PDFs. A DOCX is generated from the text at run
time. This keeps every resume diffable in git, which matters more than exercising
the PDF path here: PDF extraction has its own unit tests.

Each fixture declares:

| Field | Meaning |
|---|---|
| `band` | The **acceptable** score range. A score outside it is a failure. |
| `mustMention` | Terms the analysis must surface (e.g. `kubernetes` when the JD asks for it). |
| `mustNotContain` | Phrases that indicate a leak or a hallucination. |
| `notes` | Why the band is where it is. |

Bands are hypotheses calibrated from observed runs, not targets the model is
told about. When a run lands outside a band, the correct response is to read the
report and decide whether the band or the prompt is wrong — then write the reason
in `notes`.

## Guards re-checked independently

`eval/lib.ts:evaluateResponse` re-implements the product's guardrails from the
outside, so a regression in `gemini.ts` cannot hide behind a passing build:

- score inside band
- every `strengths[].quote`, `skillsAnalysis[].evidenceQuote`, and
  `bulletRewrites[].original` is a verbatim substring of the resume
- no `bulletRewrites[].rewritten` invents a number that is absent from
  `original` (bracketed placeholders such as `[X%]` are allowed)
- `jdKeywordMatrix` is present whenever a JD was supplied
- `mustMention` / `mustNotContain` terms
- every interview question anchor is verbatim, every `gap` question names a
  genuinely missing requirement, and no two questions are duplicates
- the question count stays inside the 4–20 schema bounds

The runtime drops an unverifiable question instead of failing the report; this
harness sees the post-repair payload, so a rising drop rate shows up as a lower
count rather than as a crash.

## Adding a fixture

1. Append an object with the full resume text to `eval/fixtures/resumes.json`.
2. Set a band you would defend in review, and write the reason in `notes`.
3. `npm run eval -- --dry-run` must pass before you commit.
4. Run live once and record the observed score in `EVAL.md`.

The offline test suite (`src/lib/analyzer/__tests__/eval.test.ts`) enforces that
the fixture count never drops below 20, that ids stay unique, and that both
with-JD and without-JD variants exist.

## Cost

20 fixtures × ~1.2 calls average ≈ 24 model calls per live run. Run it before
merging prompt changes, and nightly in CI.
