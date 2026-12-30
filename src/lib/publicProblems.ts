// One public page per problem (/problems/<number>), for sharing on social media (2026-12-30).
//
// Read with the public key, so only problems students can see come back (RLS: problem_is_visible); a hidden or
// unapproved problem has no page (404). What is public: the statement (without the "Answer with …" line), the
// ladder it belongs to and its step, difficulty and topic. Never public: answers, solutions, hints, theory.
// The statements were already readable with the public key; this only gives each one a shareable address.
//
// Kept for an hour (unstable_cache), like the ladder pages (src/lib/publicLadders.ts).
import { unstable_cache } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { publicClient } from "@/lib/visibility";
import { ladderNameOf } from "@/lib/problemCatalog";
import { getPublicCatalog, publicStatement, readAll } from "@/lib/publicLadders";

export interface PublicProblem {
    id: string;
    no: number;
    /** "Coins You Can't Make" */
    ladderName: string;
    ladderSlug: string | null;
    /** "Step 2", "Challenge" */
    stepLabel: string | null;
    /** 1-based position in the ladder, and the number of problems in it (Challenge included) */
    stepIndex: number | null;
    stepTotal: number | null;
    isChallenge: boolean;
    statement: string;
    difficulty: number;
    field: string;
    area: string | null;
    topic: string | null;
    updatedAt: string;
}

interface Row {
    id: string;
    problem_no: number | null;
    title: string | null;
    content: string | null;
    difficulty: number | null;
    category_path: string | null;
    created_at: string;
    updated_at: string | null;
}

async function build(): Promise<PublicProblem[]> {
    const anon = publicClient();
    if (!anon) return [];
    const [rows, catalog] = await Promise.all([
        readAll<Row>((from, to) =>
            (anon as unknown as SupabaseClient).from("problems")
                .select("id, problem_no, title, content, difficulty, category_path, created_at, updated_at")
                .order("id").range(from, to)),
        getPublicCatalog(),
    ]);

    const place = new Map<string, { slug: string; name: string; label: string; index: number; total: number }>();
    for (const l of catalog.ladders) {
        l.steps.forEach((s, i) => place.set(s.id, { slug: l.slug, name: l.name, label: s.label, index: i + 1, total: l.steps.length }));
    }

    const out: PublicProblem[] = [];
    for (const r of rows) {
        const statement = publicStatement(r.content);
        if (r.problem_no == null || !statement) continue;
        const at = place.get(r.id);
        const [field, area, topic] = (r.category_path || "Other").split(" > ");
        out.push({
            id: r.id,
            no: r.problem_no,
            ladderName: at?.name ?? ladderNameOf(r.title || "") ?? "Problem",
            ladderSlug: at?.slug ?? null,
            stepLabel: at?.label ?? null,
            stepIndex: at?.index ?? null,
            stepTotal: at?.total ?? null,
            isChallenge: at ? at.index === at.total : false,
            statement,
            difficulty: r.difficulty ?? 0,
            field,
            area: area || null,
            topic: topic || null,
            updatedAt: r.updated_at || r.created_at,
        });
    }
    return out.sort((a, b) => a.no - b.no);
}

const cachedBuild = unstable_cache(build, ["public-problems-v1"], { revalidate: 3600, tags: ["public-problems"] });

/** Never throws: on a database error the pages show nothing instead of failing. */
export async function getPublicProblems(): Promise<PublicProblem[]> {
    try {
        return await cachedBuild();
    } catch (e) {
        console.error("public problems:", e);
        return [];
    }
}

export async function getPublicProblem(no: number): Promise<PublicProblem | null> {
    if (!Number.isSafeInteger(no) || no <= 0) return null;
    return (await getPublicProblems()).find((p) => p.no === no) ?? null;
}

/** "Coins You Can't Make · Step 2" or just the name */
export function problemTitle(p: PublicProblem): string {
    return p.stepLabel ? `${p.ladderName} · ${p.stepLabel}` : p.ladderName;
}

/** Public address of a problem, relative ("/problems/234") */
export function problemPath(no: number): string {
    return `/problems/${no}`;
}
