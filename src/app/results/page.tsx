import type { Metadata } from "next";
import { LocalAnalysisProvider } from "@/components/results/local-analysis-provider";
import { ResultsClient } from "@/components/results/results-client";

export const metadata: Metadata = {
  title: "Your readout",
  description:
    "Your resume readout: composite score, evidence-backed strengths, prioritized gaps, ATS fixes, and targeted rewrites.",
  alternates: {
    canonical: "/results",
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function ResultsPage() {
  return (
    <LocalAnalysisProvider>
      <ResultsClient />
    </LocalAnalysisProvider>
  );
}
