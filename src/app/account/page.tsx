import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ArrowUpRight, FileText, ShieldCheck } from "lucide-react";
import { AccountMenu } from "@/components/account/account-menu";
import { ConfirmSubmitButton } from "@/components/account/confirm-submit-button";
import { DeleteAccountButton } from "@/components/account/delete-account-button";
import { SignOutButton } from "@/components/account/sign-out-button";
import { AnalyzeResumeButton } from "@/components/ui/resumeModal/analyze-resume-button";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { getRecentAnalyses } from "@/lib/db/queries/analyses";
import { getQuotaSnapshot } from "@/lib/db/queries/usage";
import { formatShortDate } from "@/lib/client/format";
import { ANALYSIS_RETENTION_LIMIT } from "@/lib/constants";
import {
  deleteAllReportsAction,
  deleteReportAction,
  updateProfile,
} from "./actions";

export const metadata: Metadata = {
  title: "Account",
  description: "Your Shortlist profile, quota, and saved reports.",
  robots: {
    index: false,
    follow: false,
  },
};

const inputClassName =
  "mt-1.5 h-10 w-full border border-hairline bg-canvas/40 px-3 text-sm text-ink placeholder:text-muted/60 transition-colors focus:border-ink";

const labelClassName =
  "font-mono text-[9px] uppercase tracking-[0.16em] text-muted";

type AccountPageProps = {
  searchParams: Promise<{ saved?: string; deleted?: string }>;
};

export default async function AccountPage({ searchParams }: AccountPageProps) {
  const session = await requireSession("/account");
  const params = await searchParams;

  const rows = await getDb()
    .select()
    .from(user)
    .where(eq(user.id, session.user.id))
    .limit(1);

  const profile = rows[0];
  if (!profile) notFound();

  const [reports, quota] = await Promise.all([
    getRecentAnalyses(session.user.id),
    getQuotaSnapshot(session.user.id),
  ]);

  const usedPercent = Math.min(
    100,
    Math.round((quota.used / quota.limit) * 100),
  );
  const resetLabel = new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
  }).format(new Date(quota.resetAt));

  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-50 border-b border-hairline bg-canvas/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-4 px-5 md:px-8">
          <Link
            href="/"
            className="flex items-center gap-3"
            aria-label="Shortlist home"
          >
            <span className="h-2.5 w-2.5 bg-accent" aria-hidden />
            <span className="font-display text-2xl leading-none tracking-tight">
              Shortlist
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <SignOutButton />
            <AccountMenu />
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-[1240px] px-5 py-10 md:px-8 md:py-14">
        <div className="flex flex-col gap-4 border-b border-hairline pb-7 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
              Account
            </p>
            <h1 className="mt-2 font-display text-5xl leading-[0.92] tracking-tight text-ink md:text-6xl">
              {profile.name}
            </h1>
            <p className="mt-2 text-sm text-muted">{profile.email}</p>
          </div>
          <AnalyzeResumeButton variant="compact" />
        </div>

        {params.saved ? (
          <p className="mt-5 border border-success/40 bg-success/5 p-3 text-xs font-medium text-success-strong">
            Profile saved.
          </p>
        ) : null}

        {params.deleted ? (
          <p className="mt-5 border border-hairline bg-surface p-3 text-xs font-medium text-ink">
            {params.deleted === "all"
              ? "All saved reports were deleted."
              : "The report was deleted."}
          </p>
        ) : null}

        <div className="mt-8 grid gap-10 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-7">
            <section aria-labelledby="profile-heading">
              <h2
                id="profile-heading"
                className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted"
              >
                Defaults for new analyses
              </h2>
              <form action={updateProfile} className="mt-4 border border-hairline bg-surface p-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label htmlFor="name" className={labelClassName}>
                      Display name
                    </label>
                    <input
                      id="name"
                      name="name"
                      maxLength={120}
                      defaultValue={profile.name}
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <label htmlFor="defaultRole" className={labelClassName}>
                      Default role
                    </label>
                    <input
                      id="defaultRole"
                      name="defaultRole"
                      maxLength={200}
                      defaultValue={profile.defaultRole ?? ""}
                      placeholder="Senior Software Engineer"
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <label htmlFor="defaultExperience" className={labelClassName}>
                      Default experience
                    </label>
                    <input
                      id="defaultExperience"
                      name="defaultExperience"
                      maxLength={120}
                      defaultValue={profile.defaultExperience ?? ""}
                      placeholder="6+ years"
                      className={inputClassName}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="defaultDomain" className={labelClassName}>
                      Default industry / domain
                    </label>
                    <input
                      id="defaultDomain"
                      name="defaultDomain"
                      maxLength={200}
                      defaultValue={profile.defaultDomain ?? ""}
                      placeholder="SaaS, fintech, healthcare"
                      className={inputClassName}
                    />
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between gap-4 border-t border-hairline pt-4">
                  <p className="text-[11px] leading-relaxed text-muted">
                    Prefilled into the analysis form. Nothing is published.
                  </p>
                  <button
                    type="submit"
                    className="inline-flex h-10 shrink-0 items-center bg-ink px-5 text-sm font-semibold text-white transition-colors hover:bg-accent-strong"
                  >
                    Save profile
                  </button>
                </div>
              </form>
            </section>

            <section aria-labelledby="reports-heading" className="mt-10">
              <div className="flex items-center justify-between gap-4">
                <h2
                  id="reports-heading"
                  className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted"
                >
                  Saved reports · {reports.length}/{ANALYSIS_RETENTION_LIMIT}
                </h2>
                {reports.length > 0 ? (
                  <form action={deleteAllReportsAction}>
                    <ConfirmSubmitButton
                      message="Delete every saved report? This cannot be undone."
                      className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted transition-colors hover:text-danger-strong"
                    >
                      Delete all
                    </ConfirmSubmitButton>
                  </form>
                ) : null}
              </div>

              {reports.length === 0 ? (
                <div className="mt-4 border border-hairline bg-surface p-6">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center border border-hairline">
                      <FileText className="h-4 w-4 text-ink" aria-hidden />
                    </span>
                    <p className="text-[13px] leading-relaxed text-muted">
                      No reports yet. Run an analysis and it will appear here.
                    </p>
                  </div>
                </div>
              ) : (
                <ul className="mt-4 divide-y divide-hairline border border-hairline bg-surface">
                  {reports.map((report) => (
                    <li
                      key={report.id}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <Link
                        href={`/reports/${report.id}`}
                        className="group flex min-w-0 items-center gap-3"
                      >
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center border border-hairline bg-canvas font-mono text-sm tabular-nums text-ink">
                          {report.data.score}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-medium text-ink group-hover:text-accent-strong">
                            {report.label}
                          </span>
                          <span className="mt-0.5 block font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
                            {formatShortDate(report.savedAt)} ·{" "}
                            {report.data.meta.fileType.toUpperCase()}
                          </span>
                        </span>
                      </Link>

                      <div className="flex items-center gap-3 sm:shrink-0">
                        <Link
                          href={`/reports/${report.id}`}
                          className="inline-flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.12em] text-muted transition-colors hover:text-ink"
                        >
                          Open
                          <ArrowUpRight className="h-3 w-3" aria-hidden />
                        </Link>
                        <form action={deleteReportAction}>
                          <input
                            type="hidden"
                            name="reportId"
                            value={report.id}
                          />
                          <ConfirmSubmitButton
                            message="Delete this report? This cannot be undone."
                            className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted transition-colors hover:text-danger-strong"
                          >
                            Delete
                          </ConfirmSubmitButton>
                        </form>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <aside className="lg:col-span-5 lg:border-l lg:border-hairline lg:pl-10">
            <section
              aria-labelledby="quota-heading"
              className="border border-hairline bg-surface p-6"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center border border-hairline">
                  <ShieldCheck className="h-4 w-4 text-ink" aria-hidden />
                </span>
                <h2
                  id="quota-heading"
                  className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted"
                >
                  Monthly quota
                </h2>
              </div>

              <p className="mt-5 font-mono text-4xl tabular-nums text-ink">
                {quota.used}
                <span className="text-lg text-muted">/{quota.limit}</span>
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                Analyses used this month. Resets {resetLabel}.
              </p>

              <div className="mt-4 h-1.5 w-full bg-hairline" aria-hidden>
                <div
                  className="h-full bg-accent-strong"
                  style={{ width: `${usedPercent}%` }}
                />
              </div>
            </section>

            <section aria-labelledby="data-heading" className="mt-6">
              <h2
                id="data-heading"
                className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted"
              >
                Data & account
              </h2>
              <div className="mt-4 border border-hairline bg-surface p-5">
                <p className="text-xs leading-relaxed text-muted">
                  Shortlist stores your three most recent derived reports and a
                  monthly counter. Uploaded PDFs and DOCX files are never
                  stored. Deleting your account removes everything.
                </p>
                <div className="mt-4 border-t border-hairline pt-4">
                  <DeleteAccountButton />
                </div>
              </div>
            </section>

            <Link
              href="/#faq"
              className="mt-6 inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.14em] text-muted transition-colors hover:text-ink"
            >
              Privacy questions
              <ArrowUpRight className="h-3 w-3" aria-hidden />
            </Link>
          </aside>
        </div>
      </main>
    </div>
  );
}
