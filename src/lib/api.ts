import { useCallback, useEffect, useState } from "react";
export type RecordData = Record<string, any>;
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code = "REQUEST_FAILED",
    public details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}
export function invalidateResources() {
  window.dispatchEvent(new Event("maintainops:data-changed"));
}
export async function api<T = any>(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const r = await fetch("/api" + path, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
  let data;
  try {
    data = await r.json();
  } catch {
    throw new ApiError(
      "The server returned an unreadable response. Please retry.",
      r.status,
      "INVALID_RESPONSE",
    );
  }
  if (!r.ok) {
    if (r.status === 401) window.dispatchEvent(new Event("session-expired"));
    throw new ApiError(
      data.error || "Request failed",
      r.status,
      data.code,
      data.details,
    );
  }
  if (method !== "GET" && !["/login", "/logout"].includes(path))
    invalidateResources();
  return data;
}
export function useResource<T = any>(path: string | null) {
  const [state, setState] = useState<{
    data: T | null;
    error: string;
    loading: boolean;
    path: string;
    tick: number;
  }>({ data: null, error: "", loading: true, path: "", tick: -1 });
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  useEffect(() => {
    window.addEventListener("maintainops:data-changed", reload);
    return () => window.removeEventListener("maintainops:data-changed", reload);
  }, [reload]);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api<T>(path, "GET", undefined, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted)
          setState({ data, error: "", loading: false, path, tick });
      })
      .catch((e) => {
        if (!controller.signal.aborted && e.name !== "AbortError")
          setState({
            data: null,
            error: e.message,
            loading: false,
            path,
            tick,
          });
      });
    return () => controller.abort();
  }, [path, tick]);
  return {
    ...(state.path === path
      ? state
      : { data: null, error: "", loading: !!path }),
    refreshing: !!path && state.path === path && state.tick !== tick,
    reload,
  };
}
