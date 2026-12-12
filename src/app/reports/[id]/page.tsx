import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ServerAnalysisProvider } from "@/components/results/server-analysis-provider";
import { requireSession } from "@/lib/auth/session";
import {
  getAnalysisForUser,
  getRecentAnalyses,
} from "@/lib/db/queries/analyses";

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

  const entries = await getRecentAnalyses(session.user.id);

  return <ServerAnalysisProvider entries={entries} activeId={report.id} />;
}
