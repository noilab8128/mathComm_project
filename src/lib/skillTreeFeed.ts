// The Skill Tree page's data (GET /api/skill-tree), worked out on the server. Server only.
//
// Sends the ladders (ids, step labels, difficulty and category ids only, no problem text) and the student's own
// record. The page works out topics and badges itself with computeSkillTree (src/lib/skillTree.ts), so the
// rules stay in one place. Before 2026-12-23 the page read every problem with its full text from the database.
import { RULES } from "@/lib/skillTree";
import { loadCatalog, type CatalogRow } from "@/lib/problemCatalog";
import { supabaseAdmin } from "@/lib/supabase-admin";
import type { SkillFeedLadder, SkillTreeFeed } from "@/lib/skillTreeFeedTypes";

type Sub = { problem_id: string; is_correct: boolean; created_at: string };
type Start = { problem_id: string; created_at: string };

export async function buildSkillTreeFeed(userId: string, email: string | null | undefined): Promise<SkillTreeFeed> {
    const [catalog, subsRes, startsRes, accountRes] = await Promise.all([
        loadCatalog(),
        supabaseAdmin.from("user_submissions").select("problem_id, is_correct, created_at").eq("user_id", userId).order("created_at", { ascending: true }).limit(10000),
        supabaseAdmin.from("user_starts").select("problem_id, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(5000),
        email
            ? supabaseAdmin.schema("next_auth").from("users").select("interested_categories").eq("email", email).maybeSingle()
            : Promise.resolve({ data: null, error: null }),
    ]);
    if (subsRes.error) throw new Error(`submissions: ${subsRes.error.message}`);
    if (startsRes.error) throw new Error(`starts: ${startsRes.error.message}`);
    const subs = (subsRes.data || []) as Sub[];
    const starts = (startsRes.data || []) as Start[];

    // --- Ladders -----------------------------------------------------------------------------------------------
    const groups = new Map<string, CatalogRow[]>();
    for (const r of catalog.rows) {
        if (r.stepLabel === null) continue;
        if (!groups.has(r.groupId)) groups.set(r.groupId, []);
        groups.get(r.groupId)!.push(r);
    }
    const ladders: SkillFeedLadder[] = [];
    const ladderOf = new Map<string, string>(); // problem id -> ladder id
    for (const [rootId, rows] of groups) {
        const root = rows.find((r) => r.isChallenge);
        if (!root) continue;
        rows.sort((a, b) => (a.stepPos ?? 0) - (b.stepPos ?? 0));
        ladders.push({
            id: rootId,
            name: root.name,
            steps: rows.map((r) => ({ id: r.id, label: r.stepLabel!, difficulty: r.difficulty, c: r.categoryIds })),
        });
        for (const r of rows) ladderOf.set(r.id, rootId);
    }

    // --- The student's record ----------------------------------------------------------------------------------
    const solved = new Set<string>();
    const tries: Record<string, [number, number]> = {};
    const wrongBefore = new Map<string, number>();
    const wrongBeforeSolve: Record<string, number> = {};
    const lastActive = new Map<string, string>(); // ladder id -> latest start or answer
    const touch = (problemId: string, at: string) => {
        const l = ladderOf.get(problemId);
        if (l && (lastActive.get(l) ?? "") < at) lastActive.set(l, at);
    };
    for (const s of subs) {
        touch(s.problem_id, s.created_at);
        const t = (tries[s.problem_id] ??= [0, 0]);
        t[0]++;
        if (s.is_correct) t[1]++;
        if (s.problem_id in wrongBeforeSolve) continue;
        if (s.is_correct) {
            solved.add(s.problem_id);
            wrongBeforeSolve[s.problem_id] = wrongBefore.get(s.problem_id) ?? 0;
        } else {
            wrongBefore.set(s.problem_id, (wrongBefore.get(s.problem_id) ?? 0) + 1);
        }
    }
    const started = new Set<string>();
    for (const s of starts) {
        if (!ladderOf.has(s.problem_id)) continue;
        started.add(s.problem_id);
        touch(s.problem_id, s.created_at);
    }

    // --- Trailblazer: solved Challenges where the student was among the first solvers ---------------------------
    const solvedChallenges = ladders.map((l) => l.id).filter((id) => solved.has(id));
    let trailblazerIds: string[] = [];
    if (solvedChallenges.length > 0) {
        const { data, error } = await supabaseAdmin
            .from("user_submissions")
            .select("problem_id, user_id, created_at")
            .in("problem_id", solvedChallenges)
            .eq("is_correct", true)
            .order("created_at", { ascending: true });
        if (error) throw new Error(`first solvers: ${error.message}`);
        const first = new Map<string, string[]>();
        for (const s of (data || []) as { problem_id: string; user_id: string }[]) {
            const list = first.get(s.problem_id) ?? [];
            if (list.length < RULES.trailblazerFirstSolvers && !list.includes(s.user_id)) list.push(s.user_id);
            first.set(s.problem_id, list);
        }
        trailblazerIds = solvedChallenges.filter((id) => first.get(id)?.includes(userId));
    }

    // --- Where the student is (same rule as the Home page's Continue card) ---------------------------------------
    let here: SkillTreeFeed["here"] = null;
    const resume = starts.find((s) => ladderOf.has(s.problem_id) && !solved.has(s.problem_id));
    if (resume) {
        here = { problemId: resume.problem_id, ladderId: ladderOf.get(resume.problem_id)! };
    } else {
        const active = ladders
            .map((l) => ({ l, next: l.steps.find((s) => !solved.has(s.id)) }))
            .filter(({ l, next }) => next && (l.steps.some((s) => solved.has(s.id)) || lastActive.has(l.id)))
            .sort((a, b) => (lastActive.get(b.l.id) ?? "").localeCompare(lastActive.get(a.l.id) ?? ""));
        if (active[0]) here = { problemId: active[0].next!.id, ladderId: active[0].l.id };
    }

    return {
        ladders,
        solvedIds: [...solved],
        startedIds: [...started],
        tries,
        wrongBeforeSolve,
        trailblazerIds,
        interests: ((accountRes.data as { interested_categories: string[] | null } | null)?.interested_categories || []).filter(Boolean),
        here,
    };
}
