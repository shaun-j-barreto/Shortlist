"use client";

import type { HistoryEntry } from "@/lib/analyzer/types";
import { AnalysisProvider } from "@/context/AnalysisContext";
import { ResultsClient } from "./results-client";

type ServerAnalysisProviderProps = {
  entries: HistoryEntry[];
  activeId: string;
  /** Set when the page already sits inside the dashboard shell. */
  chrome?: boolean;
};

export function ServerAnalysisProvider({
  entries,
  activeId,
  chrome = true,
}: ServerAnalysisProviderProps) {
  return (
    <AnalysisProvider
      mode="server"
      initialEntries={entries}
      initialActiveId={activeId}
    >
      <ResultsClient chrome={chrome} />
    </AnalysisProvider>
  );
}
