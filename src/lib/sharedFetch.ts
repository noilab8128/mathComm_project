// One request for the same address within a short time (2026-12-20, speed; window widened 2026-12-25).
// The home page and the sidebar both ask for /api/user/profile and /api/user/progress when a page opens; each server
// call costs about a second. Callers within 30 seconds share one request and its JSON, so moving between app pages
// (Home → Stats → Problems) does not ask again for numbers it just loaded.
// - `fresh` always asks the server and stores the new answer, so reloads after an answer is submitted (the stats
//   changed event) keep the shared copy current.
// - A failed request is not kept, so the next caller tries again.
// - forgetShared() drops kept answers, e.g. after Settings saves the profile.

const WINDOW_MS = 30_000;
const recent = new Map<string, { at: number; promise: Promise<unknown> }>();

/** GET `url` as JSON (null when not ok). Calls within 30 seconds share the same request; `fresh` skips the sharing. */
export function sharedJson<T = unknown>(url: string, { fresh = false }: { fresh?: boolean } = {}): Promise<T | null> {
    const now = Date.now();
    const hit = recent.get(url);
    if (!fresh && hit && now - hit.at < WINDOW_MS) return hit.promise as Promise<T | null>;
    const promise: Promise<T | null> = fetch(url)
        .then((r) => (r.ok ? (r.json() as Promise<T>) : null))
        .catch(() => null)
        .then((data) => {
            if (data === null && recent.get(url)?.promise === promise) recent.delete(url);
            return data;
        });
    recent.set(url, { at: now, promise });
    return promise;
}

/** Drop kept answers whose address starts with `prefix` (all of them when no prefix). */
export function forgetShared(prefix = ""): void {
    for (const url of [...recent.keys()]) if (url.startsWith(prefix)) recent.delete(url);
}
