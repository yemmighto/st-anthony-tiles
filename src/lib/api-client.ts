/**
 * Client-side API helper.
 *
 * Wraps `fetch` with:
 *   - try/catch for network errors ("Failed to fetch" on flaky connections)
 *   - automatic .data extraction (matches server's { data: ... } convention)
 *   - automatic .error.message extraction on non-2xx responses
 *   - structured result union so callers can distinguish network errors from
 *     server errors from success
 *
 * Never throws. Always returns a discriminated union.
 *
 * Usage:
 *   const r = await apiGet<Product[]>("/api/products");
 *   if (!r.ok) { setError(r.error); return; }
 *   setProducts(r.data);
 *
 * For POST/PATCH:
 *   const r = await apiPost<{ id: string }>("/api/trips", { ... });
 *   if (r.ok) router.push(`/trips/${r.data.id}`);
 */

export type ApiSuccess<T> = { ok: true; data: T; status: number };
export type ApiFailure = {
  ok: false;
  error: string;
  status: number; // 0 = network error (no response received)
  networkError: boolean;
};
export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

const DEFAULT_TIMEOUT_MS = 30_000;

export async function apiFetch<T = unknown>(
  url: string,
  init?: RequestInit & { timeoutMs?: number }
): Promise<ApiResult<T>> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, signal: externalSignal, ...rest } =
    init ?? {};

  // Set up timeout via AbortController unless caller already supplied a signal
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | undefined;
  let finalSignal: AbortSignal | undefined = externalSignal ?? undefined;

  if (!externalSignal) {
    controller = new AbortController();
    finalSignal = controller.signal;
    timeoutId = setTimeout(() => controller!.abort(), timeoutMs);
  }

  try {
    const res = await fetch(url, { ...rest, signal: finalSignal });

    // Clear timeout once we have a response
    if (timeoutId) clearTimeout(timeoutId);

    if (!res.ok) {
      let msg = `Request failed (${res.status})`;
      try {
        const errJson = await res.json();
        msg = errJson?.error?.message || errJson?.message || msg;
      } catch {
        // response body wasn't JSON — keep generic message
      }
      return {
        ok: false,
        error: msg,
        status: res.status,
        networkError: false,
      };
    }

    // Handle 204 No Content and empty responses gracefully
    const text = await res.text();
    if (!text) {
      return { ok: true, data: undefined as T, status: res.status };
    }

    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      // Response isn't JSON but succeeded — return the raw text as data
      return { ok: true, data: text as unknown as T, status: res.status };
    }

    // Our server convention wraps in { data: ... }
    const unwrapped =
      json && typeof json === "object" && "data" in (json as object)
        ? (json as { data: T }).data
        : (json as T);

    return { ok: true, data: unwrapped, status: res.status };
  } catch (e) {
    if (timeoutId) clearTimeout(timeoutId);

    // Aborted by timeout vs external signal
    if (e instanceof DOMException && e.name === "AbortError") {
      const isExternal = externalSignal?.aborted;
      return {
        ok: false,
        error: isExternal ? "Request cancelled" : "Request timed out",
        status: 0,
        networkError: !isExternal,
      };
    }

    const msg = e instanceof Error ? e.message : "Network error";
    return {
      ok: false,
      error: msg,
      status: 0,
      networkError: true,
    };
  }
}

// Convenience wrappers — used 90% of the time

export const apiGet = <T = unknown>(url: string) =>
  apiFetch<T>(url, { method: "GET" });

export const apiPost = <T = unknown>(url: string, body?: unknown) =>
  apiFetch<T>(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

export const apiPatch = <T = unknown>(url: string, body?: unknown) =>
  apiFetch<T>(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

export const apiDelete = <T = unknown>(url: string) =>
  apiFetch<T>(url, { method: "DELETE" });
