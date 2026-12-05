"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

export type StatusTone = "info" | "success" | "warning" | "error";

export interface StatusMessage {
  text: string;
  tone: StatusTone;
}

interface StatusBarContextValue {
  statusMessage: StatusMessage | null;
  pageSummary: string | null;
  setStatusMessage: (text: string, tone?: StatusTone, durationMs?: number) => void;
  clearStatusMessage: () => void;
  setPageSummary: (summary: string | null) => void;
}

const StatusBarContext = createContext<StatusBarContextValue | undefined>(
  undefined
);

export function StatusBarProvider({ children }: { children: ReactNode }) {
  const [statusMessage, setStatusMessageState] = useState<StatusMessage | null>(
    null
  );
  const [pageSummary, setPageSummary] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  const clearStatusMessage = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setStatusMessageState(null);
  }, []);

  const setStatusMessage = useCallback(
    (text: string, tone: StatusTone = "info", durationMs = 6000) => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setStatusMessageState({ text, tone });
      if (durationMs > 0) {
        timerRef.current = window.setTimeout(() => {
          setStatusMessageState(null);
          timerRef.current = null;
        }, durationMs);
      }
    },
    []
  );

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const value = useMemo(
    () => ({
      statusMessage,
      pageSummary,
      setStatusMessage,
      clearStatusMessage,
      setPageSummary,
    }),
    [statusMessage, pageSummary, setStatusMessage, clearStatusMessage]
  );

  return (
    <StatusBarContext.Provider value={value}>
      {children}
    </StatusBarContext.Provider>
  );
}

export function useStatusBar() {
  const context = useContext(StatusBarContext);
  if (!context) {
    throw new Error("useStatusBar must be used within StatusBarProvider");
  }
  return context;
}
