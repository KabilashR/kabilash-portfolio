import type { ApiErrorBody, ContactRequest } from "@kr/shared";

const BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ?? "";

/**
 * The API is on another origin when the site is served by a static CDN (e.g. Cloudflare Pages) and the
 * API by a separate host (e.g. Render). Free API hosts stop idle instances, and the first request after
 * that can take 20-50 s while the instance starts.
 */
export const API_IS_REMOTE = BASE !== "";

/** Longest wait for a stopped API host to start (Render free tier: ~20-50 s). */
const WAKE_TIMEOUT_MS = 60_000;

let waking: Promise<void> | null = null;

/**
 * Starts a stopped API host ahead of the first real request (a GET on the liveness probe), at most once
 * per page while it succeeds. Never throws: if it fails, the real request reports the error. A no-op when
 * the API is same-origin (the site is then served by the API, so it is already running).
 */
export function wakeApi(): Promise<void> {
  if (!API_IS_REMOTE) return Promise.resolve();
  waking ??= fetch(`${BASE}/api/health/live`, {
    cache: "no-store",
    credentials: "omit",
    signal: AbortSignal.timeout(WAKE_TIMEOUT_MS),
  }).then(
    () => undefined,
    () => {
      waking = null; // allow a later retry
    },
  );
  return waking;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly requestId?: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
  const { timeoutMs = 30_000, signal, ...rest } = init;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException("Request timed out", "TimeoutError")), timeoutMs);
  const onAbort = () => controller.abort(signal?.reason);
  signal?.addEventListener("abort", onAbort, { once: true });

  try {
    const res = await fetch(`${BASE}${path}`, { ...rest, signal: controller.signal, credentials: "same-origin" });
    if (res.status === 204) return undefined as T;
    const body = (await res.json().catch(() => null)) as unknown;
    if (!res.ok) {
      const err = (body as ApiErrorBody | null)?.error;
      throw new ApiError(
        res.status,
        err?.code ?? "INTERNAL_ERROR",
        err?.message ?? (res.status === 429 ? "Too many requests. Please wait and try again." : `Request failed (${res.status})`),
        err?.requestId,
      );
    }
    return body as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (e instanceof DOMException && (e.name === "AbortError" || e.name === "TimeoutError")) {
      if (signal?.aborted) throw e;
      throw new ApiError(0, "TIMEOUT", "The request timed out. Please try again.");
    }
    throw new ApiError(0, "NETWORK", "Could not reach the server. Check your connection and that the API is running.");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

const json = (data: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(data),
});

export const api = {
  /** Waits for the API host to be up first, so a cold start does not use up the request's own timeout. */
  contact: async (input: ContactRequest) => {
    await wakeApi();
    return request<{ accepted: boolean }>("/api/v1/contact", json(input));
  },
};
