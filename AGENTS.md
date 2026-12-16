# AGENTS.md — Shortlist (`airesume`)

## Project Overview

Shortlist is a Next.js 15 (App Router) resume diagnostic web app. Guests can browse the landing page and the public specimen report. Signed-in users upload a PDF or DOCX resume with target role metadata (and optional company/JD) to receive a deterministic + multimodal Gemini analysis, which is persisted as a derived report.

## Stack & Exact Conventions

- **Framework:** Next.js 15.3.6 (App Router, `src/` directory), React 19, TypeScript 5 (`strict: true`).
- **Styling:** Tailwind CSS v4 (`@tailwindcss/postcss`, `@import "tailwindcss"`, `@theme inline` in `src/app/globals.css`). Do NOT create a legacy `tailwind.config.ts`.
- **Animation:** Motion 12 — always import from `"motion/react"` (never `"framer-motion"`). Wrap client roots in `<MotionConfig reducedMotion="user">`.
- **Icons:** `lucide-react` ONLY. Do not use `@tabler/icons-react`.
- **Charts:** Recharts 3 (lazy-loaded via `next/dynamic`).
- **AI SDK:** `@google/genai` (`^1.22`). Use `config: { ... }` on `ai.models.generateContent(...)` — never legacy `generationConfig` and never `as any`.
- **Commands:**
  - Dev: `npm run dev`
  - Typecheck: `npx tsc --noEmit`
  - Lint: `npm run lint`
  - Test: `npm test`
  - Build: `npm run build`
  - Generate migration: `npm run db:generate`
  - Apply migration: `npm run db:migrate` (uses `DATABASE_URL_UNPOOLED`)

## Hard Constraints

- **Keep Gemini API Key:** Preserve `process.env.GEMINI_API_KEY` via `new GoogleGenAI({})`. Keep the model configurable via `process.env.GEMINI_MODEL ?? "gemini-3-flash-preview"`. Never expose keys to client bundles.
- **Zero PII Logging:** NEVER `console.log` uploaded filenames, resume text, job descriptions, or raw Gemini outputs. Guests are ephemeral. Accounts keep only the newest ten derived reports plus a monthly counter — never raw PDF/DOCX files, file names, or resume text in logs. Account deletion cascades.
- **Auth & Database:** Better Auth with Google OAuth only (no email/password, no Resend). Drizzle schema in `src/lib/db/schema.ts` is the source of truth; regenerate core auth tables with `npx @better-auth/cli generate` after changing auth config. Every analysis query must be scoped by `userId`.
- **No Secret Leakage:** Never read, print, or modify `.env` values.
- **Clean Dependencies:** Remove unused `three`, `@react-three/fiber`, `@types/three`, `tailwind-scrollbar`, and `@tabler/icons-react`.
- **No Typos in Contracts:** Always spell `strengths` correctly (retire legacy `strenghts`).

## Target Architecture (`src/`)

- `src/app/page.tsx` — React Server Component landing page composing client islands.
- `src/app/dashboard/page.tsx` — Auth-only workspace: quota, history sidebar, and the analyze entry point.
- `src/app/results/page.tsx` — Public specimen viewer (localStorage-backed sample, `idle | loading | ready | error`).
- `src/app/reports/[id]/page.tsx` — Auth-only server-loaded report inside the dashboard shell, plus the newest ten entries.
- `src/app/account/page.tsx` — Auth-only profile defaults, quota, and saved report list (rendered inside the dashboard shell).
- `src/app/login/page.tsx` — Public Google sign-in page.
- `src/app/api/submit/route.ts` — Server route (`export const maxDuration = 120`): session, durable rate limit, dedupe, atomic quota reservation, persistence, pruning.
- `src/app/api/usage/route.ts` — Remaining analyses, reset date, and form defaults.
- `src/app/api/reports/route.ts`, `src/app/api/reports/[id]/route.ts` — User-scoped report deletion.
- `src/app/api/auth/[...all]/route.ts` — Better Auth handler.
- `src/middleware.ts` — Optimistic cookie redirect for `/account` and `/reports/*`.
- `src/lib/db/`
  - `index.ts` — Lazy Neon + Drizzle client (`DATABASE_URL`).
  - `schema.ts` — Better Auth core tables plus `analyses` and `usage_counters`.
  - `queries/analyses.ts` — User-scoped report reads, upsert + prune, deletion.
  - `queries/usage.ts` — Monthly counter and quota snapshot.
- `src/lib/auth/`
  - `server.ts` — Lazy Better Auth config (Google provider, `nextCookies`, delete-user).
  - `client.ts` — Browser auth client.
  - `session.ts` / `route.ts` — Server-side session guards.
- `src/lib/quota.ts` — UTC period math and quota snapshots.
- `src/lib/analyzer/`
  - `extract.ts` — Server-side PDF (`unpdf` or `pdf-parse` with `serverExternalPackages`) + DOCX (`mammoth`) text extraction & magic-byte validation.
  - `deterministic.ts` — Layer 1 objective ATS hygiene, quantification density, weak-verb detection, and JD keyword overlap.
  - `schema.ts` — Shared Zod schemas, JSON Schema export, and inferred TypeScript types.
  - `gemini.ts` — Typed `@google/genai` multimodal call (PDF via `inlineData`; DOCX via extracted text) with `responseJsonSchema`, Zod parse, and 1 retry.
  - `scoring.ts` — Deterministic weighted 0–100 score calculation (never trust LLM total arithmetic).
  - `fingerprint.ts` — SHA-256 content hash used for durable per-user dedupe.
  - `evidence-map.ts` — deterministic coverage map built from stored analysis JSON.

## Design System Rules ("Editorial Instrument")

- **Palette:** Warm Alabaster primary canvas (`#FAF9F6`), pure white elevated cards (`#FFFFFF`), Deep Carbon primary ink (`#111113`), muted slate ink (`#52525B`), crisp `1px` architectural hairlines (`#E4E2DC`), and disciplined Signal Vermilion accent (`#EA580C`). Support semantic status colors only: Emerald (`#059669`), Amber (`#D97706`), Rose (`#E11D48`). (Optional tokenized dark mode `#0B0B0D` if toggled cleanly via CSS variables.)
- **Typography:** Load via `next/font/google` in `src/app/layout.tsx` (`Instrument Serif` or `Sora` for display, `Plus Jakarta Sans` for UI/body, `JetBrains Mono` for scores/metrics with `tabular-nums`). Never use `Alumni Sans` for body copy.
- **Anti-Slop Ban:** No 400-div background grids (`background-boxes.tsx` must be removed), no glowing orbs, no purple AI gradients, no fake social proof.
- **Tailwind v4 Hygiene:** Use explicit arbitrary values where needed (`duration-[1500ms]`, `z-[100]`); verify no unstyled text relies on broken near-white `--foreground`.

## Verification Gate (Mandatory After Every Phase)

1. `npx tsc --noEmit` — 0 errors, 0 `as any` casts in touched files.
2. `npm run lint` — 0 warnings/errors.
3. `npm run build` — clean production build.
