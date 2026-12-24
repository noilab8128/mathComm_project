// The problem on the login page's left panel (2026-12-24). Server only.
//
// Each visit shows one problem at random:
//   1. among problems an admin picked (problems.show_on_login, "Login page" button on /admin/problems), or
//   2. when none is picked, among short Challenge problems.
// Only problems students can see are used (read with the public key, so the database rule decides), and only the
// statement goes to the page: no answer, solution or hint. Statements with LaTeX or pictures are skipped because
// the login page draws plain text. The candidates are kept for 10 minutes per server instance.
import { loadCatalog, type CatalogRow } from "@/lib/problemCatalog";
import { publicClient } from "@/lib/visibility";

export interface LoginSample {
    /** Ladder name (or the problem's title outside a ladder) */
    name: string;
    /** "Challenge", "Step 2", … or null outside a ladder */
    part: string | null;
    text: string;
    /** Steps before the Challenge, for "5 short steps lead up to it."; 0 when it does not apply */
    stepsBefore: number;
}

/** Shown when the database cannot be read or nothing fits (the page's sample before 2026-12-24). */
export const FALLBACK_SAMPLE: LoginSample = {
    name: "Fibonacci Stairs",
    part: "Challenge",
    text: "In how many ways can 2026 be written as a sum of different numbers from the list 1, 2, 3, 5, 8, 13, 21, …?",
    stepsBefore: 5,
};

const AUTO_MAX_CHARS = 300;
const PICKED_MAX_CHARS = 600;
const TTL_MS = 10 * 60_000;
const PAGE = 1000;

let cached: { at: number; picked: LoginSample[]; auto: LoginSample[] } | null = null;

/** The statement as plain text for the panel, or null when it cannot be shown there. */
export function plainStatement(content: string | null | undefined): string | null {
    if (!content) return null;
    // LaTeX and pictures need the problem window's renderer
    if (/\$|\\\(|\\\[|<img|!\[/i.test(content)) return null;
    const text = content
        .split(/\n+/)
        .map((line) => line.trim().replace(/^(Setup|Rule|Problem|Question)\s*:\s*/i, ""))
        // The answer-format line is for the problem window, not for a teaser
        .filter((line) => line && !/^answer (with|as|in)\b/i.test(line))
        .join(" ")
        .replace(/\s*Answer (with|as|in) [^.]*\.\s*$/i, "")
        .replace(/\s+/g, " ")
        .trim();
    return text || null;
}

function sampleOf(row: CatalogRow, text: string): LoginSample {
    return {
        name: row.name,
        part: row.stepLabel,
        text,
        stepsBefore: row.isChallenge && row.stepTotal ? Math.max(0, row.stepTotal - 1) : 0,
    };
}

async function readStatements(): Promise<Map<string, { content: string | null; picked: boolean }>> {
    const anon = publicClient();
    const out = new Map<string, { content: string | null; picked: boolean }>();
    if (!anon) return out;
    // show_on_login exists once supabase/sql/login_sample.sql has run; until then nothing counts as picked
    let withPick = true;
    for (let from = 0; ; from += PAGE) {
        const read = (columns: string) => anon.from("problems").select(columns).order("id").range(from, from + PAGE - 1);
        let res = await read(withPick ? "id, content, show_on_login" : "id, content");
        if (res.error && withPick && res.error.code === "42703") {
            withPick = false;
            res = await read("id, content");
        }
        if (res.error) throw res.error;
        const rows = (res.data || []) as unknown as { id: string; content: string | null; show_on_login?: boolean }[];
        for (const r of rows) out.set(r.id, { content: r.content, picked: r.show_on_login === true });
        if (rows.length < PAGE) break;
    }
    return out;
}

async function candidates() {
    if (cached && Date.now() - cached.at < TTL_MS) return cached;
    const [{ rows }, statements] = await Promise.all([loadCatalog(), readStatements()]);
    const picked: LoginSample[] = [];
    const auto: LoginSample[] = [];
    for (const row of rows) {
        const s = statements.get(row.id);
        const text = plainStatement(s?.content);
        if (!s || !text) continue;
        if (s.picked && text.length <= PICKED_MAX_CHARS) picked.push(sampleOf(row, text));
        if (row.isChallenge && text.length <= AUTO_MAX_CHARS) auto.push(sampleOf(row, text));
    }
    cached = { at: Date.now(), picked, auto };
    return cached;
}

/** One sample for this visit. Never throws: falls back to FALLBACK_SAMPLE. */
export async function pickLoginSample(): Promise<LoginSample> {
    try {
        const { picked, auto } = await candidates();
        const list = picked.length > 0 ? picked : auto;
        if (list.length === 0) return FALLBACK_SAMPLE;
        return list[Math.floor(Math.random() * list.length)];
    } catch (e) {
        console.error("Login sample failed:", e instanceof Error ? e.message : e);
        return FALLBACK_SAMPLE;
    }
}
