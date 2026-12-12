"use client";

import type { ReactNode } from "react";
import { AnalysisProvider } from "@/context/AnalysisContext";

export function LocalAnalysisProvider({ children }: { children: ReactNode }) {
  return <AnalysisProvider mode="local">{children}</AnalysisProvider>;
}
