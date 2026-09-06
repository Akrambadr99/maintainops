import { useCallback, useEffect, useState } from "react";
export type RecordData = Record<string, any>;
const resourceCache = new Map<
  string,
  { data: unknown; expiresAt: number }
>();
const inFlightResources = new Map<string, Promise<unknown>>();
const RESOURCE_CACHE_MS = 15_000;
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
  resourceCache.clear();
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
function readResource<T>(path: string, force = false) {
  const existing = inFlightResources.get(path);
  if (existing) return existing as Promise<T>;
  const cached = resourceCache.get(path);
  if (!force && cached && cached.expiresAt > Date.now())
    return Promise.resolve(cached.data as T);
  const request = api<T>(path).then((data) => {
    resourceCache.set(path, {
      data,
      expiresAt: Date.now() + RESOURCE_CACHE_MS,
    });
    return data;
  });
  inFlightResources.set(path, request);
  return request.finally(() => inFlightResources.delete(path));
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
    readResource<T>(path, tick > 0)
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
