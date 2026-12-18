// How admin screens show a problem's identity.
// Every problem has a permanent number (problems.problem_no, supabase/sql/problem_numbers.sql), shown as "P-000238":
// 6 digits, more from one million on. Until that SQL has run, screens fall back to the first 8 characters of the
// UUID ("#3f2a9c1d"). Both can be searched on the Problems and Reviews pages.

/** "P-000238" from the problem number, or "#3f2a9c1d" from the UUID when there is no number yet */
export function problemCode(problemNo: number | null | undefined, id: string) {
    return problemNo ? `P-${String(problemNo).padStart(6, "0")}` : `#${shortId(id)}`;
}

/** The number in a search such as "P-000238", "p238" or "238"; null when the text is not a problem number */
export function parseProblemNo(text: string): number | null {
    const m = text.trim().match(/^(?:p-?)?(\d{1,15})$/i);
    if (!m) return null;
    const n = Number(m[1]);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
}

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
