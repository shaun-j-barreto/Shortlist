"use client";

import { WorkspaceUnavailable } from "@/components/workspace/workspace-unavailable";

export default function WorkspaceError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <WorkspaceUnavailable reset={reset} />;
}
