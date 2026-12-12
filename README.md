# Shortlist

A resume diagnostic for signed-in users. Upload a text-based PDF or DOCX with target role metadata and get a deterministic ATS audit plus a multimodal read of the document itself. Every strength, gap, and rewrite is tied to a verbatim line from the resume; missing metrics stay bracketed instead of being invented.

Live surface: landing page (`/`), public specimen (`/results`), Google sign-in (`/login`), saved reports (`/reports/[id]`), and the account page (`/account`).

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

1. **Validate & extract** — MIME and magic-byte checks, then PDF text extraction or DOCX text plus headings. Image-only PDFs are rejected before any model call.
2. **Deterministic telemetry** — words, pages, bullets, contacts, sections, quantification rate, weak verbs, repeated starters, and JD token overlap are computed in code.
3. **Multimodal read** — the PDF is sent inline alongside the extracted text; DOCX is sent as text plus headings. The model returns structured JSON against a simplified schema.
4. **Verify & score** — the response is parsed by a strict Zod contract. Quotes must be verbatim substrings, invented numbers are rejected, and one corrective retry is allowed. The weighted total and ATS caps are applied server-side; the model never supplies the final total.

## Privacy and storage

- Uploaded files are processed in memory and never persisted by the application. No file bytes or file names are stored.
- Every analysis requires Google sign-in.
- Accounts keep exactly the **newest three derived reports** (score, telemetry, evidence quotes) and a **monthly usage counter**. Older rows are pruned on each insert.
- Analysis allowance: **10 completed analyses per user per calendar month (UTC)**, including cache hits. The counter resets on the 1st.
- Reports can be deleted individually or all at once; deleting the account cascades to sessions, accounts, reports, and counter rows.
- Operational logs contain event metadata only — never file names, resume text, job descriptions, or model output. The in-memory cache is keyed per user (`userId:contentHash`).
- The public specimen at `/results` is stored in `localStorage` and never touches the database.
- An in-memory LRU cache (50 entries, 30 minutes) and a per-user sliding-window burst limit (10 requests per 15 minutes) are per server instance and best-effort. The monthly quota is enforced in Postgres.

## Project map

```
src/app/                  routes, metadata, robots/sitemap/manifest, error + 404
src/app/api/submit/       auth + quota + analysis endpoint (maxDuration = 60)
src/app/api/usage/        quota snapshot and form defaults
src/app/api/reports/      user-scoped report deletion
src/app/account/          profile defaults, quota, saved reports, delete account
src/app/login/            Google sign-in
src/app/reports/          server-loaded reports
src/components/landing/   server-rendered landing sections + focused client islands
src/components/results/   readout dashboard, history, compare, empty/error states
src/components/account/   account menu, sign out, delete account
src/components/ui/        accessible dialog, upload dropzone, result panels
src/context/              local/server report state machine
src/lib/analyzer/         extraction, deterministic telemetry, schema, Gemini, scoring, cache
src/lib/auth/             Better Auth server config, client, session guards
src/lib/client/           sample storage, typed submit helper, formatting
src/lib/db/               Drizzle schema, Neon client, user-scoped queries
src/lib/quota.ts          UTC month period and quota snapshots
```

## Deployment notes

- Vercel limits request bodies to about 4.5 MB, while the app allows 5 MB. Oversized uploads can be rejected before the route runs.
- The in-memory cache and burst limiter do not span serverless instances; treat them as best-effort. The monthly quota is durable in Postgres.
- Run `npm run db:migrate` with `DATABASE_URL_UNPOOLED` before the first deploy and after schema changes.
- Set the Google OAuth redirect URI to `https://<production-domain>/api/auth/callback/google`.
- `metadataBase` resolves from `NEXT_PUBLIC_SITE_URL`, then `VERCEL_PROJECT_PRODUCTION_URL`, then `http://localhost:3000`.
- Security headers and noindex rules for `/reports`, `/account`, and `/login` are configured in `next.config.ts`.
