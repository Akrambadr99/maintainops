import { useEffect, useState } from "react";
export type RecordData = Record<string, any>;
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
  const data = await r.json();
  if (!r.ok) {
    if (r.status === 401) window.dispatchEvent(new Event("session-expired"));
    throw new Error(data.error || "Request failed");
  }
  return data;
}
export function useResource<T = any>(path: string) {
  const [state, setState] = useState<{
    data: T | null;
    error: string;
    loading: boolean;
    path: string;
  }>({ data: null, error: "", loading: true, path: "" });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api<T>(path, "GET", undefined, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted)
          setState({ data, error: "", loading: false, path });
      })
      .catch((e) => {
        if (e.name !== "AbortError")
          setState({ data: null, error: e.message, loading: false, path });
      });
    return () => controller.abort();
  }, [path, tick]);
  return {
    ...(state.path === path ? state : { data: null, error: "", loading: true }),
    reload: () => setTick((n) => n + 1),
  };
}
