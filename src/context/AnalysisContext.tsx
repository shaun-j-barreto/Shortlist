"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import type { HistoryEntry } from "@/lib/analyzer/types";
import {
  ACTIVE_KEY,
  HISTORY_KEY,
  clearHistory,
  clearLegacyKeys,
  persistAnalysis,
  readSnapshot,
  removeEntry,
  setActiveEntry,
} from "@/lib/client/analysis-store";
import { SAMPLE_ANALYSIS } from "@/lib/client/sample-analysis";

export type AnalysisStatus = "idle" | "loading" | "ready" | "error";
export type AnalysisMode = "local" | "server";

type AnalysisContextValue = {
  mode: AnalysisMode;
  status: AnalysisStatus;
  entries: HistoryEntry[];
  activeId: string | null;
  active: HistoryEntry | null;
  storageError: boolean;
  loadSample: () => void;
  selectEntry: (id: string) => void;
  deleteEntry: (id: string) => void;
  clearAll: () => void;
  retry: () => void;
};

const AnalysisContext = createContext<AnalysisContextValue | undefined>(
  undefined,
);

type AnalysisProviderProps = {
  mode: AnalysisMode;
  initialEntries?: HistoryEntry[];
  initialActiveId?: string | null;
  children: ReactNode;
};

export function AnalysisProvider({
  mode,
  initialEntries = [],
  initialActiveId = null,
  children,
}: AnalysisProviderProps) {
  const router = useRouter();
  const [status, setStatus] = useState<AnalysisStatus>(
    mode === "server" ? "ready" : "idle",
  );
  const [entries, setEntries] = useState<HistoryEntry[]>(
    mode === "server" ? initialEntries : [],
  );
  const [activeId, setActiveId] = useState<string | null>(
    mode === "server"
      ? (initialActiveId ?? initialEntries[0]?.id ?? null)
      : null,
  );
  const [storageError, setStorageError] = useState(false);

  const hydrate = useCallback(() => {
    setStatus("loading");
    clearLegacyKeys();
    const snapshot = readSnapshot();
    setEntries(snapshot.entries);
    setActiveId(snapshot.activeId);
    setStorageError(snapshot.error);
    setStatus(
      snapshot.error && snapshot.entries.length === 0 ? "error" : "ready",
    );
  }, []);

  useEffect(() => {
    if (mode !== "local") return;
    hydrate();
  }, [mode, hydrate]);

  useEffect(() => {
    if (mode !== "server") return;
    setEntries(initialEntries);
    setActiveId(initialActiveId ?? initialEntries[0]?.id ?? null);
    setStatus("ready");
  }, [mode, initialEntries, initialActiveId]);

  useEffect(() => {
    if (mode !== "local") return;

    function onStorage(event: StorageEvent) {
      if (event.key !== HISTORY_KEY && event.key !== ACTIVE_KEY) return;
      const snapshot = readSnapshot();
      setEntries(snapshot.entries);
      setActiveId(snapshot.activeId);
      setStorageError(snapshot.error);
      setStatus(
        snapshot.error && snapshot.entries.length === 0 ? "error" : "ready",
      );
    }

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [mode]);

  const loadSample = useCallback(() => {
    const snapshot = persistAnalysis(SAMPLE_ANALYSIS, { isSample: true });

    if (mode === "server") {
      router.push("/results");
      return;
    }

    setEntries(snapshot.entries);
    setActiveId(snapshot.activeId);
    setStorageError(snapshot.error);
    setStatus("ready");
  }, [mode, router]);

  const selectEntry = useCallback(
    (id: string) => {
      setActiveId(id);

      if (mode === "local") {
        setActiveEntry(id);
        return;
      }

      // The dashboard shell renders the history sidebar on the server, so a
      // URL push is what keeps the active row in sync with this selection.
      router.push(`/reports/${id}`, { scroll: false });
    },
    [mode, router],
  );

  const deleteEntry = useCallback(
    (id: string) => {
      if (mode === "server") {
        void (async () => {
          try {
            const response = await fetch(`/api/reports/${id}`, {
              method: "DELETE",
            });
            if (!response.ok) throw new Error("delete failed");

            const next = entries.filter((entry) => entry.id !== id);
            const nextActive =
              activeId === id ? (next[0]?.id ?? null) : activeId;

            setEntries(next);
            setActiveId(nextActive);

            if (nextActive) {
              router.replace(`/reports/${nextActive}`);
            } else {
              router.replace("/dashboard");
            }
          } catch {
            setStorageError(true);
          }
        })();
        return;
      }

      const snapshot = removeEntry(id, activeId);
      setEntries(snapshot.entries);
      setActiveId(snapshot.activeId);
      setStatus(
        snapshot.error && snapshot.entries.length === 0 ? "error" : "ready",
      );
    },
    [mode, activeId, entries, router],
  );

  const clearAll = useCallback(() => {
    if (mode === "server") {
      void (async () => {
        try {
          const response = await fetch("/api/reports", { method: "DELETE" });
          if (!response.ok) throw new Error("clear failed");
          setEntries([]);
          setActiveId(null);
          router.replace("/dashboard");
        } catch {
          setStorageError(true);
        }
      })();
      return;
    }

    const snapshot = clearHistory();
    setEntries(snapshot.entries);
    setActiveId(snapshot.activeId);
    setStatus(snapshot.error ? "error" : "ready");
  }, [mode, router]);

  const retry = useCallback(() => {
    if (mode === "server") {
      setStorageError(false);
      router.refresh();
      return;
    }
    hydrate();
  }, [mode, hydrate, router]);

  const active = useMemo(() => {
    if (entries.length === 0) return null;
    return entries.find((entry) => entry.id === activeId) ?? entries[0];
  }, [entries, activeId]);

  const value = useMemo<AnalysisContextValue>(
    () => ({
      mode,
      status,
      entries,
      activeId,
      active,
      storageError,
      loadSample,
      selectEntry,
      deleteEntry,
      clearAll,
      retry,
    }),
    [
      mode,
      status,
      entries,
      activeId,
      active,
      storageError,
      loadSample,
      selectEntry,
      deleteEntry,
      clearAll,
      retry,
    ],
  );

  return (
    <AnalysisContext.Provider value={value}>
      {children}
    </AnalysisContext.Provider>
  );
}

export function useAnalysis(): AnalysisContextValue {
  const context = useContext(AnalysisContext);

  if (!context) {
    throw new Error("useAnalysis must be used within an AnalysisProvider");
  }

  return context;
}
