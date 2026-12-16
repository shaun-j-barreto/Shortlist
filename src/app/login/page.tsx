import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { safeNextPath } from "@/lib/auth/next-path";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in with Google to analyze resumes and keep your reports.",
  robots: {
    index: false,
    follow: false,
  },
};

type LoginPageProps = {
  searchParams: Promise<{ next?: string | string[] }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const next = safeNextPath(params.next ?? "/dashboard");
  const session = await getSession();

  if (session) {
    redirect(next);
  }

  return (
    <main
      id="main-content"
      className="flex min-h-screen items-center justify-center bg-canvas px-5 py-16"
    >
      <div className="w-full max-w-md">
        <Link
          href="/"
          className="flex items-center justify-center gap-3"
          aria-label="Shortlist home"
        >
          <span className="h-2.5 w-2.5 bg-accent" aria-hidden />
          <span className="font-display text-3xl leading-none tracking-tight">
            Shortlist
          </span>
        </Link>

        <div className="mt-8 border border-hairline bg-surface p-7">
          <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
            Account
          </p>
          <h1 className="mt-2 font-display text-4xl leading-none tracking-tight text-ink">
            Sign in to analyze.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Google is the only sign-in method. Your three most recent reports
            stay attached to your account; uploaded files are never stored.
          </p>

          <div className="mt-6">
            <GoogleSignInButton callbackURL={next} />
          </div>

          <p className="mt-4 text-[11px] leading-relaxed text-muted">
            Ten analyses per calendar month. No passwords to remember or reset.
          </p>
        </div>

        <div className="mt-5 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted transition-colors hover:text-ink"
          >
            Back to home
          </Link>
          <Link
            href="/results"
            className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted transition-colors hover:text-ink"
          >
            Open the specimen
          </Link>
        </div>
      </div>
    </main>
  );
}
