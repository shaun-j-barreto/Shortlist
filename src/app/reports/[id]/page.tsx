import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/shell";
import { ServerAnalysisProvider } from "@/components/results/server-analysis-provider";
import { requireSession } from "@/lib/auth/session";
import {
  getAnalysisForUser,
  getRecentAnalyses,
  toAnalysisSummary,
} from "@/lib/db/queries/analyses";
import { getQuotaSnapshot } from "@/lib/db/queries/usage";

export const metadata: Metadata = {
  title: "Report",
  description: "A saved resume diagnostic report.",
  robots: {
    index: false,
    follow: false,
  },
};

type ReportPageProps = {
  params: Promise<{ id: string }>;
};

export default async function ReportPage({ params }: ReportPageProps) {
  const { id } = await params;
  const session = await requireSession(`/reports/${id}`);

  const report = await getAnalysisForUser(session.user.id, id);
  if (!report) notFound();

  const [entries, quota] = await Promise.all([
    getRecentAnalyses(session.user.id),
    getQuotaSnapshot(session.user.id),
  ]);

  // One query for both the report history and the sidebar projection.
  const summaries = entries.map(toAnalysisSummary);

  return (
    <DashboardShell summaries={summaries} quota={quota} activeId={report.id}>
      <ServerAnalysisProvider
        entries={entries}
        activeId={report.id}
        chrome={false}
      />
    </DashboardShell>
  );
}
