// How admin screens show a problem's identity. Problems have only a UUID (no running number), so lists show its
// first 8 characters ("#3f2a9c1d"): stable, unique in practice, and searchable on the Problems and Reviews pages.

/** First 8 characters of a problem's UUID, shown as "#3f2a9c1d" */
export const shortId = (id: string) => (id || "").replace(/-/g, "").slice(0, 8);

/** A date as YYYY-MM-DD in local time ("2026-10-26"), or "" */
export function shortDate(iso?: string | null) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
