import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "./supabase-admin";
import { parseProblemNo } from "@/lib/problemIds";
import { parseCodeNumber } from "@/lib/problemCodes";

/**
 * Server-side reads for the admin problem editor (/admin/problems), with the service key.
 * Called only from /api/admin/* routes after requireAdmin().
 *
 * Before 2026-11-19 the editor read with the public anon key in the browser. Since problem_visibility.sql hides
 * unapproved problems from that key, new problems vanished from the editor as soon as they were saved. Reading here
 * shows every problem, and tells the editor which ones students cannot see (`hiddenIds`).
 */

const SORTS = ["newest", "oldest", "difficulty_asc", "difficulty_desc"] as const;
type Sort = (typeof SORTS)[number];
const MAX_PAGE_SIZE = 100;

export interface ProblemListQuery {
    page: number;
    pageSize: number;
    difficulty?: number[];
    category?: string;
    isGenerated?: boolean;
    isReviewed?: boolean;
    search?: string;
    sortBy: Sort;
}

function bool(value: string | null): boolean | undefined {
    return value === "true" ? true : value === "false" ? false : undefined;
}

/** Query string of GET /api/admin/problems -> checked query. Bad values fall back to the defaults. */
export function parseListQuery(params: URLSearchParams): ProblemListQuery {
    const page = Math.max(1, Math.floor(Number(params.get("page")) || 1));
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(Number(params.get("pageSize")) || 20)));
    const difficulty = (params.get("difficulty") || "")
        .split(",").map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 10);
    const sort = params.get("sortBy");
    // PostgREST's or=(...) syntax breaks on these characters, so they are removed from the search text.
    const search = (params.get("search") || "").replace(/[,()\\*%]/g, " ").trim().slice(0, 100);
    const category = (params.get("category") || "").trim().slice(0, 200);
    return {
        page,
        pageSize,
        difficulty: difficulty.length > 0 ? difficulty : undefined,
        category: category || undefined,
        isGenerated: bool(params.get("isGenerated")),
        isReviewed: bool(params.get("isReviewed")),
        search: search || undefined,
        sortBy: (SORTS as readonly string[]).includes(sort || "") ? (sort as Sort) : "newest",
    };
}

type Row = Record<string, unknown> & { id: string };

const CHUNK = 150; // ids per `in (...)` query, so the request URL stays short

function chunks<T>(list: T[], size = CHUNK): T[][] {
    const out: T[][] = [];
    for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
    return out;
}

/** Ids among `ids` that the public key cannot read (hidden from students), or null if that could not be checked. */
async function hiddenFromPublic(ids: string[]): Promise<string[] | null> {
    if (ids.length === 0) return [];
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) return null;
    const anon = createClient(url, anonKey, { auth: { persistSession: false } });
    const visible = new Set<string>();
    for (const part of chunks(ids)) {
        const { data, error } = await anon.from("problems").select("id").in("id", part);
        if (error) {
            console.error("Admin problem list: visibility check failed:", error.message);
            return null;
        }
        for (const r of data || []) visible.add((r as { id: string }).id);
    }
    return ids.filter((id) => !visible.has(id));
}

/** Every row of a light select, a page at a time (PostgREST returns at most 1000 rows per request). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function allRows<T>(make: () => any): Promise<T[]> {
    const out: T[] = [];
    for (let from = 0; ; from += 1000) {
        const { data, error } = await make().range(from, from + 999);
        if (error) throw error;
        out.push(...((data || []) as T[]));
        if (!data || data.length < 1000) return out;
    }
}

/** The UUID range that starts with a typed ID prefix ("#3f2a9c1d", at least 4 hex digits), or null */
function idPrefixRange(text: string): [string, string] | null {
    const hex = text.trim().replace(/^#/, "").replace(/-/g, "").toLowerCase();
    if (!/^[0-9a-f]{4,32}$/.test(hex)) return null;
    const fmt = (h: string) => `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
    return [fmt(hex.padEnd(32, "0")), fmt(hex.padEnd(32, "f"))];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function withFilters(query: any, q: ProblemListQuery, difficulty = q.difficulty) {
    if (difficulty) query = query.in("difficulty", difficulty);
    if (q.category) query = query.ilike("category_path", `%${q.category}%`);
    if (q.isGenerated !== undefined) query = query.eq("is_generated", q.isGenerated);
    if (q.isReviewed !== undefined) query = query.eq("is_reviewed", q.isReviewed);
    if (q.search) {
        const parts = [`title.ilike.%${q.search}%`, `content.ilike.%${q.search}%`];
        const range = idPrefixRange(q.search);
        if (range) parts.push(`and(id.gte.${range[0]},id.lte.${range[1]})`);
        // "P-000238", "p238" or "238": the problem number (supabase/sql/problem_numbers.sql)
        const no = parseProblemNo(q.search);
        if (no) parts.push(`problem_no.eq.${no}`);
        // "AL-B26-0000234-01" or "0000234-01": the ladder's main problem (src/lib/problemCodes.ts)
        const ladderNo = parseCodeNumber(q.search);
        if (ladderNo) parts.push(`problem_no.eq.${ladderNo}`);
        query = query.or(parts.join(","));
    }
    return query;
}

const BANDS = { easy: [1, 2, 3], medium: [4, 5, 6], hard: [7, 8, 9, 10] } as const;

/**
 * Counts for the stat cards over every problem that matches the filters (not only the loaded page): total and by
 * difficulty band. Before 2026-12-16 the cards counted the rows on the current page, so they changed per page.
 */
async function listStats(q: ProblemListQuery) {
    const head = (difficulty?: readonly number[]) => {
        // A band outside the difficulty filter has no matches
        const d = difficulty ? difficulty.filter((n) => !q.difficulty || q.difficulty.includes(n)) : q.difficulty;
        if (difficulty && d && d.length === 0) return Promise.resolve(0);
        return withFilters(supabaseAdmin.from("problems").select("id", { count: "exact", head: true }), q, d ? [...d] : undefined)
            .then(({ count, error }: { count: number | null; error: unknown }) => { if (error) throw error; return count ?? 0; });
    };
    const [easy, medium, hard] = await Promise.all([head(BANDS.easy), head(BANDS.medium), head(BANDS.hard)]);
    return { easy, medium, hard };
}


type Light = { id: string; created_at: string | null; difficulty: number | null };
type Link = { parent_problem_id: string; child_problem_id: string; sequence_order: number | null };

/**
 * One page of the editor list, counted in units: a ladder (its top problem with every problem linked below it) or
 * a single problem. Before 2026-12-16 a page was 20 problems, so a page showed only a few ladders and a ladder
 * could be split over pages. A unit is listed when any of its problems matches the filters; the whole ladder is
 * loaded. Also returned: all hierarchy links, the known sources, which loaded problems are hidden from students,
 * their review state, and counts over every matching problem.
 */
export async function listProblems(q: ProblemListQuery) {
    const [all, matched, links, sourceRes, stats] = await Promise.all([
        allRows<Light>(() => supabaseAdmin.from("problems").select("id, created_at, difficulty").order("id")),
        allRows<{ id: string }>(() => withFilters(supabaseAdmin.from("problems").select("id"), q).order("id")),
        allRows<Link>(() => supabaseAdmin.from("problem_hierarchies").select("*").order("id")),
        supabaseAdmin.from("problems").select("source").not("source", "is", null).not("source", "eq", ""),
        listStats(q),
    ]);
    if (sourceRes.error) throw sourceRes.error;

    // Units: follow parent links up to the top problem (a loop stops at the first repeat)
    const byId = new Map(all.map((p) => [p.id, p]));
    const parentOf = new Map<string, string>();
    const childrenOf = new Map<string, Link[]>();
    for (const l of links) {
        if (!byId.has(l.parent_problem_id) || !byId.has(l.child_problem_id)) continue;
        if (!parentOf.has(l.child_problem_id)) parentOf.set(l.child_problem_id, l.parent_problem_id);
        const list = childrenOf.get(l.parent_problem_id) || [];
        list.push(l);
        childrenOf.set(l.parent_problem_id, list);
    }
    const rootOf = (id: string) => {
        const seen = new Set([id]);
        let cur = id;
        while (parentOf.has(cur) && !seen.has(parentOf.get(cur)!)) {
            cur = parentOf.get(cur)!;
            seen.add(cur);
        }
        return cur;
    };
    const membersOf = (root: string) => {
        const out: string[] = [];
        const stack = [root];
        const seen = new Set<string>();
        while (stack.length) {
            const id = stack.pop()!;
            if (seen.has(id)) continue;
            seen.add(id);
            out.push(id);
            for (const l of childrenOf.get(id) || []) stack.push(l.child_problem_id);
        }
        return out;
    };

    const roots = Array.from(new Set(matched.map((m) => rootOf(m.id)))).filter((id) => byId.has(id));
    const time = (id: string) => byId.get(id)?.created_at || "";
    const diff = (id: string) => byId.get(id)?.difficulty ?? 0;
    roots.sort((a, b) =>
        q.sortBy === "difficulty_asc" ? diff(a) - diff(b) || time(b).localeCompare(time(a))
            : q.sortBy === "difficulty_desc" ? diff(b) - diff(a) || time(b).localeCompare(time(a))
                : q.sortBy === "oldest" ? time(a).localeCompare(time(b)) : time(b).localeCompare(time(a)));

    const from = (q.page - 1) * q.pageSize;
    const pageRoots = roots.slice(from, from + q.pageSize);
    const pageIds = Array.from(new Set(pageRoots.flatMap(membersOf)));

    // Full rows (with solutions), review state and student visibility of the loaded problems, all asked at once
    // (one wait instead of one per chunk plus one for visibility; 2026-12-20)
    const fullRows: Row[] = [];
    const statusById: Record<string, { reviewStatus: string; autoStatus: string }> = {};
    const [parts, hiddenIds] = await Promise.all([
        Promise.all(chunks(pageIds).map((part) => Promise.all([
            supabaseAdmin.from("problems").select("*, solutions(*)").in("id", part),
            supabaseAdmin.from("problem_verification_status").select("problem_id, review_status, auto_status").in("problem_id", part),
        ]))),
        hiddenFromPublic(pageIds),
    ]);
    for (const [rowsRes, statusRes] of parts) {
        if (rowsRes.error) throw rowsRes.error;
        if (statusRes.error) throw statusRes.error;
        fullRows.push(...((rowsRes.data || []) as Row[]));
        for (const st of statusRes.data || []) {
            statusById[st.problem_id] = { reviewStatus: st.review_status, autoStatus: st.auto_status };
        }
    }
    const rootSet = new Set(pageRoots);
    const order = new Map(pageRoots.map((id, i) => [id, i]));
    const problems = fullRows.filter((r) => rootSet.has(r.id)).sort((a, b) => order.get(a.id)! - order.get(b.id)!);
    const children = fullRows.filter((r) => !rootSet.has(r.id));

    const sources = Array.from(new Set(
        ((sourceRes.data || []) as { source: string | null }[]).map((r) => r.source).filter((s): s is string => !!s),
    )).sort();
    const ladders = roots.filter((id) => (childrenOf.get(id) || []).length > 0).length;
    // Main problems: matching problems with nothing above them (a ladder's top problem or a single problem).
    const main = matched.filter((m) => !parentOf.has(m.id)).length;

    return {
        problems,
        children,
        hierarchies: links,
        count: roots.length, // units (ladders and single problems) matching the filters
        stats: { total: matched.length, ...stats, ladders, singles: roots.length - ladders, main, sub: matched.length - main },
        sources,
        hiddenIds,
        statusById,
    };
}

/** One problem with its solutions (in order), or null. */
export async function getProblem(id: string) {
    const { data, error } = await supabaseAdmin
        .from("problems")
        .select("*, solutions(*)")
        .eq("id", id)
        .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const solutions = ((data as { solutions?: { sequence_order: number | null }[] }).solutions || [])
        .slice().sort((a, b) => (a.sequence_order || 0) - (b.sequence_order || 0));
    return { ...data, solutions };
}
