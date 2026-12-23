// The student Problems page's list (GET /api/problems), worked out on the server. Server only.
//
// One row per problem students can see. A ladder's steps carry their place in the ladder ("Step 2", 2 of 5) so
// the list can show it, and the default order (newest) keeps a ladder's problems together, Step 1 to Challenge.
//
// The list without the user's own progress is kept for a minute per server instance, so paging and filtering do
// not read every problem again. When the catalogue grows into tens of thousands of problems this should move into
// a database view with paging there; the API's shape can stay the same.
import { publicClient } from "@/lib/visibility";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getDifficultyLabel } from "@/lib/supabase";

export interface CatalogRow {
    id: string;
    /** Ladder name for ladder problems, else the title */
    name: string;
    title: string;
    /** "Step 2", "Bridge", "Challenge"; null for a problem outside any ladder */
    stepLabel: string | null;
    /** Place in the ladder in study order (1 = first step) and the number of problems in it, Challenge included */
    stepPos: number | null;
    stepTotal: number | null;
    isChallenge: boolean;
    difficulty: number;
    level: string;
    topic: string;
    categoryPath: string | null;
    /** Category ids (field, area, topic); used by the skill tree to place the problem on the skill map */
    categoryIds: [number | null, number | null, number | null];
    likes: number;
    /** Number of students with a correct answer */
    solvedBy: number;
    /** Ordering keys: the ladder (or the problem itself) and when it was added */
    groupId: string;
    groupCreated: string;
}

export interface Catalog {
    rows: CatalogRow[];
    topics: string[];
    levels: string[];
}

const LEVEL_ORDER = ["Easy", "Medium", "Hard", "Olympiad"];
const TTL_MS = 60_000;
const PAGE = 1000;
let cached: { at: number; catalog: Catalog } | null = null;

type ProblemRow = {
    id: string; title: string; difficulty: number; level: string | null; category_path: string | null; created_at: string; likes_count: number | null;
    category_level1: number | null; category_level2: number | null; category_level3: number | null;
};
type LinkRow = { parent_problem_id: string; child_problem_id: string; stage_name: string | null; sequence_order: number | null };

/** Every row of a read, a page at a time. */
async function readAll<T>(read: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>): Promise<T[]> {
    const out: T[] = [];
    for (let from = 0; ; from += PAGE) {
        const { data, error } = await read(from, from + PAGE - 1);
        if (error) throw new Error(error.message);
        out.push(...((data || []) as T[]));
        if (!data || data.length < PAGE) return out;
    }
}

/** "Dots on a Circle — Challenge" → "Dots on a Circle"; also strips "— Step 2" and "— Bridge". */
export function ladderNameOf(title: string) {
    return title.replace(/\s*[—–-]\s*(Challenge|Step\s*\d+|Bridge)\b.*$/i, "").trim() || title;
}

async function build(): Promise<Catalog> {
    const anon = publicClient();
    if (!anon) throw new Error("Supabase is not configured");

    // Read as students read (public key), so only problems they can see come back
    const [problems, links, correct] = await Promise.all([
        readAll<ProblemRow>((from, to) =>
            anon.from("problems").select("id, title, difficulty, level, category_path, created_at, likes_count, category_level1, category_level2, category_level3").order("id").range(from, to)),
        readAll<LinkRow>((from, to) =>
            anon.from("problem_hierarchies").select("parent_problem_id, child_problem_id, stage_name, sequence_order").order("id").range(from, to)),
        readAll<{ problem_id: string; user_id: string }>((from, to) =>
            supabaseAdmin.from("user_submissions").select("problem_id, user_id").eq("is_correct", true).order("id").range(from, to)),
    ]);

    const byId = new Map(problems.map((p) => [p.id, p]));

    const solvers = new Map<string, Set<string>>();
    for (const s of correct) {
        if (!solvers.has(s.problem_id)) solvers.set(s.problem_id, new Set());
        solvers.get(s.problem_id)!.add(s.user_id);
    }

    // Ladders: a visible root with its visible steps in sequence order, the root (Challenge) last
    const stepsOf = new Map<string, LinkRow[]>();
    for (const l of links) {
        if (!byId.has(l.child_problem_id)) continue;
        if (!stepsOf.has(l.parent_problem_id)) stepsOf.set(l.parent_problem_id, []);
        stepsOf.get(l.parent_problem_id)!.push(l);
    }
    const place = new Map<string, { root: string; label: string; pos: number; total: number }>();
    for (const [rootId, steps] of stepsOf) {
        steps.sort((a, b) => (a.sequence_order ?? 0) - (b.sequence_order ?? 0));
        const total = steps.length + (byId.has(rootId) ? 1 : 0);
        steps.forEach((s, i) => {
            if (!place.has(s.child_problem_id)) place.set(s.child_problem_id, { root: rootId, label: s.stage_name || `Step ${i + 1}`, pos: i + 1, total });
        });
        if (byId.has(rootId)) place.set(rootId, { root: rootId, label: "Challenge", pos: total, total });
    }

    const rows: CatalogRow[] = problems.map((p) => {
        const where = place.get(p.id);
        const root = where ? byId.get(where.root) : undefined;
        return {
            id: p.id,
            title: p.title,
            name: where ? ladderNameOf(root?.title ?? p.title) : p.title,
            stepLabel: where?.label ?? null,
            stepPos: where?.pos ?? null,
            stepTotal: where?.total ?? null,
            isChallenge: !!where && where.root === p.id,
            difficulty: p.difficulty,
            level: p.level || getDifficultyLabel(p.difficulty),
            topic: p.category_path?.split(" > ")[0] || "Other",
            categoryPath: p.category_path,
            categoryIds: [p.category_level1, p.category_level2, p.category_level3],
            likes: p.likes_count ?? 0,
            solvedBy: solvers.get(p.id)?.size ?? 0,
            groupId: where?.root ?? p.id,
            groupCreated: (root ?? p).created_at,
        };
    });

    const levelsPresent = new Set(rows.map((r) => r.level));
    return {
        rows,
        topics: [...new Set(rows.map((r) => r.topic))].sort(),
        levels: [...LEVEL_ORDER.filter((l) => levelsPresent.has(l)), ...[...levelsPresent].filter((l) => !LEVEL_ORDER.includes(l)).sort()],
    };
}

export async function loadCatalog(): Promise<Catalog> {
    if (cached && Date.now() - cached.at < TTL_MS) return cached.catalog;
    const catalog = await build();
    cached = { at: Date.now(), catalog };
    return catalog;
}

export const SORTS = ["newest", "oldest", "easiest", "hardest", "solved", "liked"] as const;
export type Sort = (typeof SORTS)[number];

/** Newest ladder first, a ladder's problems together in study order */
function byGroup(a: CatalogRow, b: CatalogRow, newestFirst = true) {
    const t = a.groupCreated.localeCompare(b.groupCreated);
    if (t !== 0) return newestFirst ? -t : t;
    if (a.groupId !== b.groupId) return a.groupId.localeCompare(b.groupId);
    return (a.stepPos ?? 0) - (b.stepPos ?? 0);
}

export function sortRows(rows: CatalogRow[], sort: Sort) {
    const out = [...rows];
    switch (sort) {
        case "oldest": return out.sort((a, b) => byGroup(a, b, false));
        case "easiest": return out.sort((a, b) => a.difficulty - b.difficulty || byGroup(a, b));
        case "hardest": return out.sort((a, b) => b.difficulty - a.difficulty || byGroup(a, b));
        case "solved": return out.sort((a, b) => b.solvedBy - a.solvedBy || byGroup(a, b));
        case "liked": return out.sort((a, b) => b.likes - a.likes || byGroup(a, b));
        default: return out.sort((a, b) => byGroup(a, b));
    }
}
