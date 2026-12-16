# Shortlist

A resume diagnostic for signed-in users. Upload a text-based PDF or DOCX with target role metadata and get a deterministic ATS audit plus a multimodal read of the document itself. Every strength, gap, and rewrite is tied to a verbatim line from the resume; missing metrics stay bracketed instead of being invented.

Live surface: landing page (`/`), public specimen (`/results`), Google sign-in (`/login`), saved reports (`/reports/[id]`), shareable redacted reports (`/s/[token]`), and the account page (`/account`). Internal operations live at `/ops` behind an email allowlist.

## Stack

- Next.js 15.3 App Router with React 19 and TypeScript (strict)
- Tailwind CSS v4 (tokens in `src/app/globals.css`, no legacy config)
- Motion 12 (`motion/react`) and `lucide-react`
- Recharts 3, lazy-loaded for the profile distribution chart
- Zod schemas shared by validation and score contracts
- `@google/genai` with Gemini 3 Flash (`GEMINI_MODEL` overrides the default)
- PDF extraction with `unpdf`; DOCX extraction with `mammoth`
- Neon Postgres + Drizzle ORM for report history and quotas
- Better Auth with Google OAuth only

## Local development

```bash
npm install
cp .env.example .env   # then fill values manually
npm run db:generate
npm run db:migrate
npm run dev            # http://localhost:3000
npm run typecheck
npm run lint
npm test
npm run build
```

Required environment: `DATABASE_URL` (pooled), `DATABASE_URL_UNPOOLED` (migrations only), `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GEMINI_API_KEY`. Never commit or print them. `GEMINI_MODEL` is optional and defaults to `gemini-3-flash-preview`.

Google OAuth redirect URI: `http://localhost:3000/api/auth/callback/google` (swap the origin in production).

## How an analysis runs

1. **Deduplicate** — the file bytes plus target metadata are hashed. A repeat submission returns the stored report and never reaches the model or the quota.
2. **Validate & extract** — MIME and magic-byte checks, then PDF text extraction or DOCX text plus headings. Image-only PDFs are rejected before any model call.
3. **Deterministic telemetry** — words, pages, bullets, contacts, sections, quantification rate, weak verbs, repeated starters, and JD token overlap are computed in code.
4. **Multimodal read** — the PDF is sent inline alongside the extracted text; DOCX is sent as text plus headings. The model returns structured JSON against a simplified schema.
5. **Verify & score** — the response is parsed by a strict Zod contract. Quotes must be verbatim substrings, invented numbers are rejected, and one corrective retry is allowed. The weighted total and ATS caps are applied server-side; the model never supplies the final total.

## Evaluation

Twenty synthetic resumes with pre-registered score bands, run through the same
`analyzeResume()` path the product uses. The runner also independently re-checks
every guard: verbatim quotes, invented numbers, and the JD keyword matrix.

```bash
npm run eval -- --dry-run   # offline: fixtures → DOCX → extract → telemetry
npm run eval                # live model calls (needs GEMINI_API_KEY)
```

The offline dry run is a CI step on every pull request; the full set runs nightly
with the secret. Bands are hypotheses and are recorded in [`EVAL.md`](EVAL.md)
along with the fixture matrix and known failure modes.

## Operations

`/ops` renders aggregates from the last seven days: p50/p95 model latency, retry
rate, validation-failure rate, average tokens, estimated cost per analysis, score
distribution, and daily counters for dedupe hits, quota rejections, and
rate-limit rejections.

Access is an `OPS_EMAILS` allowlist. Anyone else — signed in or not — gets a 404,
and the route is `noindex`. The dashboard selects numbers and enums only; it
never loads resume text, file names, or model output. Latency and score
aggregates cover retained rows (the newest three per account), while the event
counters are not pruned.

Server errors go to Sentry only when a DSN is configured. Collection is switched off per
category (`SENTRY_DATA_COLLECTION` in `src/lib/observability/sentry-options.ts`),
and `scrubPayload` redacts emails, phones, profile URLs, request bodies, and any
string over 200 characters before an event leaves the process.

## Privacy and storage

- Uploaded files are processed in memory and never persisted by the application. No file bytes or file names are stored.
- Every analysis requires Google sign-in.
- Accounts keep exactly the **newest three derived reports** (score, telemetry, evidence quotes) and a **monthly usage counter**. Older rows are pruned on each insert.
- Analysis allowance: **10 completed analyses per user per calendar month (UTC)**. A repeat submission of the same file and metadata returns the stored report and does not consume allowance. The counter resets on the 1st.
- A quota unit is **reserved atomically before** the model call and settled afterwards, so two concurrent submissions cannot both spend the last one. A reservation orphaned by a killed request is reclaimed after three minutes rather than locking the account out.
- Reports can be deleted individually or all at once; deleting the account cascades to sessions, accounts, reports, counter rows, and rate-limit rows.
- Operational logs contain event metadata only — never file names, resume text, job descriptions, or model output. Dedupe is keyed per user by a SHA-256 content hash.
- The public specimen at `/results` is stored in `localStorage` and never touches the database.
- The burst limit (10 requests per 15 minutes) and the dedupe index both live in Postgres, so they survive cold starts and span every serverless instance. Expired limiter windows are pruned on each request.

## Project map

```
src/app/                  routes, metadata, robots/sitemap/manifest, error + 404
src/app/api/submit/       auth + quota + analysis endpoint (maxDuration = 120)
src/app/api/usage/        quota snapshot and form defaults
src/app/api/reports/      user-scoped deletion, share tokens, Markdown export
src/app/ops/              internal metrics dashboard (allowlisted, not indexed)
src/app/s/                public read-only redacted share page
src/app/account/          profile defaults, quota, saved reports, delete account
src/app/login/            Google sign-in
src/app/reports/          server-loaded reports
src/components/landing/   server-rendered landing sections + focused client islands
src/components/results/   readout dashboard, history, compare, empty/error states
src/components/account/   account menu, sign out, delete account
src/components/ui/        accessible dialog, upload dropzone, result panels
src/context/              local/server report state machine
src/lib/analyzer/         extraction, deterministic telemetry, schema, Gemini, scoring, fingerprint
src/lib/auth/             Better Auth server config, client, session guards, ops allowlist
src/lib/client/           sample storage, typed submit helper, formatting
src/lib/db/               Drizzle schema, Neon client, user-scoped queries, quota, rate limits, ops counters
src/lib/observability/    Sentry init options and the PII scrubber
src/lib/redact.ts         identity removal for shared pages and exports
src/lib/quota.ts          UTC month period and quota snapshots
eval/                     golden-set fixtures, runner, offline dry run
```

## Deployment notes

- Vercel limits request bodies to about 4.5 MB, while the app allows 5 MB. Oversized uploads can be rejected before the route runs.
- Run `npm run db:migrate` with `DATABASE_URL_UNPOOLED` before the first deploy and after schema changes. The quota reservation, dedupe, and rate limiting all require the migrations in `drizzle/`.
- Set the Google OAuth redirect URI to `https://<production-domain>/api/auth/callback/google`.
- `metadataBase` resolves from `NEXT_PUBLIC_SITE_URL`, then `VERCEL_PROJECT_PRODUCTION_URL`, then `http://localhost:3000`.
- Security headers, the full CSP, and noindex rules for `/reports`, `/account`, `/login`, `/ops`, and `/s/*` are configured in `next.config.ts`.
- `OPS_EMAILS` is a comma-separated allowlist for `/ops`. Unset or empty means the route 404s for everyone.
- `SENTRY_DSN` is optional. Without it the server-side error-reporting code is inert; with it, every event passes through a scrubber that removes emails, phones, URLs, request bodies, and strings longer than 200 characters. Reporting is deliberately server-only: the browser SDK would add ~80 kB to first load for errors Next already surfaces with a digest.
