// One request for the same address at the same time (2026-12-20, speed).
// The home page and the sidebar both ask for /api/user/profile and /api/user/progress when a page opens; each server
// call costs about a second, so callers within a short window share one request and its JSON.

const WINDOW_MS = 3000;
const recent = new Map<string, { at: number; promise: Promise<unknown> }>();

/** GET `url` as JSON (null when not ok). Calls within 3 seconds share the same request; `fresh` skips the sharing. */
export function sharedJson<T = unknown>(url: string, { fresh = false }: { fresh?: boolean } = {}): Promise<T | null> {
    const now = Date.now();
    const hit = recent.get(url);
    if (!fresh && hit && now - hit.at < WINDOW_MS) return hit.promise as Promise<T | null>;
    const promise = fetch(url)
        .then((r) => (r.ok ? (r.json() as Promise<T>) : null))
        .catch(() => null);
    recent.set(url, { at: now, promise });
    return promise;
}
