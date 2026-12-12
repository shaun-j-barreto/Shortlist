import { persistAnalysis } from "@/lib/client/analysis-store";
import { SAMPLE_ANALYSIS } from "@/lib/client/sample-analysis";

/**
 * Persists the specimen report in localStorage and opens the sample viewer.
 * Used by the landing page and the analysis modal so neither needs the
 * server-mode analysis provider.
 */
export function openSampleReport(push: (href: string) => void): void {
  persistAnalysis(SAMPLE_ANALYSIS, { isSample: true });
  push("/results");
}
