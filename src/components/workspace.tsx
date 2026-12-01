"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import type { CodingState, PublicState } from "@/lib/types";
import { I18nProvider } from "@/lib/i18n";

type WorkspaceValue = {
  state: PublicState | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  send: (url: string, init?: RequestInit) => Promise<PublicState>;
  replaceCoding: (canvasId: string, coding: CodingState) => void;
};

const WorkspaceContext = createContext<WorkspaceValue | null>(null);

function readState(body: unknown): PublicState | null {
  if (!body || typeof body !== "object") return null;
  const record = body as { canvases?: unknown; state?: { canvases?: unknown } };
  if (Array.isArray(record.canvases)) return body as PublicState;
  if (record.state && Array.isArray(record.state.canvases)) return record.state as PublicState;
  return null;
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PublicState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const response = await fetch("/api/state", { cache: "no-store" });
    const body = (await response.json()) as { error?: string };
    if (!response.ok) throw new Error(body.error || "无法读取画布");
    const next = readState(body);
    if (!next) throw new Error("返回的数据不完整");
    setState(next);
    setError(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    reload()
      .catch((reason: Error) => {
        if (!cancelled) setError(reason.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const stateRef = useRef(state);
  stateRef.current = state;

  const send = useCallback(async (url: string, init?: RequestInit) => {
    const response = await fetch(url, {
      ...init,
      headers: {
        ...(init?.body instanceof FormData ? {} : { "content-type": "application/json" }),
        ...init?.headers,
      },
    });
    const body = (await response.json()) as { error?: string };
    const next = readState(body);
    if (next) setState(next);
    if (!response.ok) {
      const message = body.error || "请求失败";
      toast.error(message);
      throw new Error(message);
    }
    return (next ?? stateRef.current) as PublicState;
  }, []);

  const replaceCoding = useCallback((canvasId: string, coding: CodingState) => {
    setState((current) => {
      if (!current) return current;
      return {
        ...current,
        canvases: current.canvases.map((canvas) =>
          canvas.id === canvasId ? { ...canvas, coding } : canvas,
        ),
      };
    });
  }, []);

  const value = useMemo(
    () => ({ state, loading, error, reload, send, replaceCoding }),
    [state, loading, error, reload, send, replaceCoding],
  );

  return (
    <WorkspaceContext.Provider value={value}>
      <I18nProvider locale={state?.preferences.locale ?? "zh"}>{children}</I18nProvider>
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("Workspace missing");
  return value;
}
