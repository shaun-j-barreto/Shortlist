"use client";

import type { HistoryEntry } from "@/lib/analyzer/types";
import { AnalysisProvider } from "@/context/AnalysisContext";
import { ResultsClient } from "./results-client";

type ServerAnalysisProviderProps = {
  entries: HistoryEntry[];
  activeId: string;
};

export function ServerAnalysisProvider({
  entries,
  activeId,
}: ServerAnalysisProviderProps) {
  return (
    <AnalysisProvider
      mode="server"
      initialEntries={entries}
      initialActiveId={activeId}
    >
      <ResultsClient />
    </AnalysisProvider>
  );
}
