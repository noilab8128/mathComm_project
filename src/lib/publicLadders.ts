// Public ladder pages (/ladders, /ladders/<slug>) and the landing page's topic list, 2026-12-24.
//
// Read with the public key, so only problems students can see come back (RLS: problem_is_visible).
// What is public: ladder name, field/area/topic, the step list with difficulty, and the statements of
// Step 1 and the Challenge, plus "Beyond the ladder" (similar contest problems and research problems).
// Never public: answers, solutions, hints, theory, guides, the middle steps' statements, proof problems.
//
// Kept for an hour (unstable_cache), so these pages do not wait on the database on every visit.
import { unstable_cache } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { publicClient } from "@/lib/visibility";
import { ladderNameOf } from "@/lib/problemCatalog";

export interface PublicStep {
    id: string;
    label: string; // "Step 1", "Bridge", "Challenge"
    difficulty: number;
    /** Only for Step 1 and the Challenge */
    statement: string | null;
}

export interface PublicExtra {
    kind: "similar" | "research";
    title: string;
    meta: string | null;
    body: string | null;
    link: string | null;
}

export interface PublicLadder {
    slug: string;
    rootId: string;
    name: string;
    field: string;
    fieldSlug: string;
    area: string | null;
    topic: string | null;
    /** First step first, Challenge last */
    steps: PublicStep[];
    minDifficulty: number;
    maxDifficulty: number;
    createdAt: string;
    updatedAt: string;
    extras: PublicExtra[];
}

export interface PublicField {
    name: string;
    slug: string;
    problems: number;
    ladders: number;
    /** Topics (the finest category level) with the most problems first */
    areas: { name: string; problems: number }[];
}

export interface PublicCatalog {
    ladders: PublicLadder[];
    fields: PublicField[];
    problemCount: number;
}

/** Same rule as supabase/sql/ladder_slug.sql: "Coins You Can't Make" → "coins-you-cant-make". */
export function slugify(text: string): string {
    return text.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** The statement without the answer-format line, which only makes sense in the problem window. */
export function publicStatement(content: string | null | undefined): string | null {
    if (!content) return null;
    const text = content
        .split("\n")
        .filter((line) => !/^\s*answer (with|as|in)\b/i.test(line))
        .join("\n")
        .replace(/\s*Answer (with|as|in) [^.\n]*\.\s*$/i, "")
        .trim();
    return text || null;
}

/** One line of plain text for descriptions and list excerpts. LaTeX markers are dropped, the rest kept. */
export function excerpt(text: string | null, max = 160): string {
    if (!text) return "";
    const plain = text
        .replace(/^(Setup|Rule|Problem|Question)\s*:\s*/gim, "")
        .replace(/\$\$?|\\\(|\\\)|\\\[|\\\]/g, "")
        .replace(/\s+/g, " ")
        .trim();
    return plain.length <= max ? plain : `${plain.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}

type ProblemRow = {
    id: string; title: string; content: string | null; difficulty: number; category_path: string | null;
    created_at: string; updated_at: string | null; ladder_slug?: string | null;
};
type LinkRow = { parent_problem_id: string; child_problem_id: string; stage_name: string | null; sequence_order: number | null };
type ExtraRow = { root_problem_id: string; kind: string; sort_order: number; title: string; meta: string | null; body: string | null; link: string | null };

const PAGE = 1000;

export async function readAll<T>(read: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string; code?: string } | null }>): Promise<T[]> {
    const out: T[] = [];
    for (let from = 0; ; from += PAGE) {
        const { data, error } = await read(from, from + PAGE - 1);
        if (error) throw Object.assign(new Error(error.message), { code: error.code });
        out.push(...((data || []) as T[]));
        if (!data || data.length < PAGE) return out;
    }
}

async function readProblems(anon: SupabaseClient): Promise<ProblemRow[]> {
    const base = "id, title, content, difficulty, category_path, created_at, updated_at";
    const read = (columns: string) => readAll<ProblemRow>((from, to) => anon.from("problems").select(columns).order("id").range(from, to));
    try {
        return await read(`${base}, ladder_slug`);
    } catch (e) {
        // Before supabase/sql/ladder_slug.sql has run, the column does not exist: slugs come from the names.
        if ((e as { code?: string }).code === "42703") return read(base);
        throw e;
    }
}

async function build(): Promise<PublicCatalog> {
    const anon = publicClient();
    if (!anon) return { ladders: [], fields: [], problemCount: 0 };

    const [problems, links, extras] = await Promise.all([
        readProblems(anon as unknown as SupabaseClient),
        readAll<LinkRow>((from, to) =>
            anon.from("problem_hierarchies").select("parent_problem_id, child_problem_id, stage_name, sequence_order").order("id").range(from, to)),
        // ladder_extras is not in the generated types; proof problems (with hints and proofs) are left out
        readAll<ExtraRow>((from, to) =>
            (anon as unknown as SupabaseClient).from("ladder_extras").select("root_problem_id, kind, sort_order, title, meta, body, link")
                .in("kind", ["similar", "research"]).order("sort_order").range(from, to)).catch(() => [] as ExtraRow[]),
    ]);

    const byId = new Map(problems.map((p) => [p.id, p]));
    const stepsOf = new Map<string, LinkRow[]>();
    for (const l of links) {
        if (!byId.has(l.parent_problem_id) || !byId.has(l.child_problem_id)) continue;
        if (!stepsOf.has(l.parent_problem_id)) stepsOf.set(l.parent_problem_id, []);
        stepsOf.get(l.parent_problem_id)!.push(l);
    }
    const extrasOf = new Map<string, PublicExtra[]>();
    for (const x of extras) {
        if (x.kind !== "similar" && x.kind !== "research") continue;
        if (!extrasOf.has(x.root_problem_id)) extrasOf.set(x.root_problem_id, []);
        extrasOf.get(x.root_problem_id)!.push({ kind: x.kind, title: x.title, meta: x.meta, body: x.body, link: x.link });
    }

    // Oldest ladder first, so a later ladder with the same name gets "-2" and earlier addresses never change
    const roots = [...stepsOf.keys()].map((id) => byId.get(id)!).sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
    const used = new Set<string>();
    const ladders: PublicLadder[] = [];
    for (const root of roots) {
        const name = ladderNameOf(root.title);
        let slug = root.ladder_slug || slugify(name) || root.id;
        for (let n = 2; used.has(slug); n++) slug = `${slugify(name)}-${n}`;
        used.add(slug);

        const rows = stepsOf.get(root.id)!.sort((a, b) => (a.sequence_order ?? 0) - (b.sequence_order ?? 0));
        const steps: PublicStep[] = rows.map((l, i) => {
            const p = byId.get(l.child_problem_id)!;
            return { id: p.id, label: l.stage_name || `Step ${i + 1}`, difficulty: p.difficulty, statement: i === 0 ? publicStatement(p.content) : null };
        });
        steps.push({ id: root.id, label: "Challenge", difficulty: root.difficulty, statement: publicStatement(root.content) });

        const [field, area, topic] = (root.category_path || "Other").split(" > ");
        const members = [root, ...rows.map((l) => byId.get(l.child_problem_id)!)];
        ladders.push({
            slug,
            rootId: root.id,
            name,
            field,
            fieldSlug: slugify(field),
            area: area || null,
            topic: topic || null,
            steps,
            minDifficulty: Math.min(...steps.map((s) => s.difficulty)),
            maxDifficulty: Math.max(...steps.map((s) => s.difficulty)),
            createdAt: root.created_at,
            updatedAt: members.map((m) => m.updated_at || m.created_at).sort().at(-1)!,
            extras: extrasOf.get(root.id) ?? [],
        });
    }

    // Fields from every visible problem, so the counts match the Problems page
    const fieldMap = new Map<string, { problems: number; ladders: number; areas: Map<string, number> }>();
    for (const p of problems) {
        const [field, area, topic] = (p.category_path || "Other").split(" > ");
        if (!fieldMap.has(field)) fieldMap.set(field, { problems: 0, ladders: 0, areas: new Map() });
        const f = fieldMap.get(field)!;
        f.problems += 1;
        const name = topic || area;
        if (name) f.areas.set(name, (f.areas.get(name) ?? 0) + 1);
    }
    for (const l of ladders) {
        const f = fieldMap.get(l.field);
        if (f) f.ladders += 1;
    }
    const fields = [...fieldMap.entries()]
        .filter(([name]) => name !== "Other")
        .map(([name, f]) => ({
            name,
            slug: slugify(name),
            problems: f.problems,
            ladders: f.ladders,
            areas: [...f.areas.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([n, c]) => ({ name: n, problems: c })),
        }))
        .sort((a, b) => b.problems - a.problems || a.name.localeCompare(b.name));

    return { ladders, fields, problemCount: problems.length };
}

const cachedBuild = unstable_cache(build, ["public-ladders-v1"], { revalidate: 3600, tags: ["public-ladders"] });

/** Never throws: on a database error the pages show an empty list instead of failing. */
export async function getPublicCatalog(): Promise<PublicCatalog> {
    try {
        return await cachedBuild();
    } catch (e) {
        console.error("public ladders:", e);
        return { ladders: [], fields: [], problemCount: 0 };
    }
}

export async function getPublicLadder(slug: string): Promise<PublicLadder | null> {
    const { ladders } = await getPublicCatalog();
    return ladders.find((l) => l.slug === slug) ?? null;
}

/** Where "Solve" goes: the Problems page opens this problem (src/components/Problems.tsx reads ?open=). */
export function solveHref(problemId: string) {
    return `/dashboard?page=problems&open=${encodeURIComponent(problemId)}`;
}

/** Sign-up (or sign-in) first, then back to the problem. */
export function signupHref(problemId: string, mode: "signup" | "signin" = "signup") {
    const sp = new URLSearchParams({ next: solveHref(problemId) });
    if (mode === "signup") sp.set("mode", "signup");
    return `/login?${sp}`;
}
