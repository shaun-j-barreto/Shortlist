"use client";

import { ReactNode } from "react";
import { MotionConfig } from "motion/react";
import { ModalProvider } from "@/components/ui/resumeModal/animated-modal";
import { AnalyzeResumeModalHost } from "@/components/ui/resumeModal/analyze-resume-modal";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <ModalProvider>
        {children}
        <AnalyzeResumeModalHost />
      </ModalProvider>
    </MotionConfig>
  );
}
