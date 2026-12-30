// The Leaderboard in Community (2026-12-30): members ranked by Rating points (RP), this week or all time, overall
// or in one field. Server only. Staff (admin, reviewer) are left out, as on the old Top Solvers list.
//  - All time: the stored totals (user_stats, user_category_stats).
//  - This week: RP from correct answers since Monday 00:00 Korea time (activity_logs, SOLVE_CORRECT rows; admin
//    point adjustments are not part of the week).
// Rankings are cached for 5 minutes; who "you" are is added per request, and user ids never leave the server.
import { unstable_cache } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { calculateLevel, calculateTier, koreanWeekStart } from "@/lib/progression";

export type LeaderPeriod = "week" | "all";
export const LIST_SIZE = 50;
const MAX_ROWS = 5000; // enough for now; past this, ranks below are left out

interface Ranked { userId: string; rp: number; solved: number | null }
export interface LeaderRow { rank: number; name: string; image: string | null; level: number; tier: string; rp: number; solved: number | null; me: boolean }
export interface LeaderBoard {
    period: LeaderPeriod;
    field: number | null;
    weekStart: string;
    fields: { id: number; name: string }[];
    rows: LeaderRow[];
    /** The signed-in member's place, also when outside the list; null with no RP in this view */
    me: LeaderRow | null;
    ranked: number;
}

async function staffIds(): Promise<Set<string>> {
    const { data } = await supabaseAdmin.from("user_roles").select("user_id").in("role", ["admin", "reviewer"]);
    return new Set(((data || []) as { user_id: string }[]).map((r) => r.user_id));
}

/** Highest first; the same RP shares a rank (1, 2, 2, 4) */
function withRanks(list: Ranked[]): (Ranked & { rank: number })[] {
    const sorted = [...list].sort((a, b) => b.rp - a.rp);
    let rank = 0;
    return sorted.map((r, i) => {
        if (i === 0 || r.rp !== sorted[i - 1].rp) rank = i + 1;
        return { ...r, rank };
    });
}

async function rankAll(field: number | null): Promise<Ranked[]> {
    if (field === null) {
        const { data, error } = await supabaseAdmin.from("user_stats").select("user_id, ranking_points, problems_solved").gt("ranking_points", 0).order("ranking_points", { ascending: false }).limit(MAX_ROWS);
        if (error) throw error;
        return ((data || []) as { user_id: string; ranking_points: number; problems_solved: number | null }[]).map((r) => ({ userId: r.user_id, rp: Number(r.ranking_points), solved: r.problems_solved ?? null }));
    }
    const { data, error } = await supabaseAdmin.from("user_category_stats").select("user_id, ranking_points").eq("category_level1_id", field).gt("ranking_points", 0).order("ranking_points", { ascending: false }).limit(MAX_ROWS);
    if (error) throw error;
    return ((data || []) as { user_id: string; ranking_points: number }[]).map((r) => ({ userId: r.user_id, rp: Number(r.ranking_points), solved: null }));
}

async function rankWeek(field: number | null, since: string): Promise<Ranked[]> {
    const { data, error } = await supabaseAdmin.from("activity_logs").select("user_id, problem_id, rp_change").eq("action_type", "SOLVE_CORRECT").gte("created_at", since).gt("rp_change", 0).limit(20000);
    if (error) throw error;
    let logs = (data || []) as { user_id: string; problem_id: string | null; rp_change: number }[];
    if (field !== null) {
        const ids = [...new Set(logs.map((l) => l.problem_id).filter((x): x is string => !!x))];
        const inField = new Set<string>();
        for (let i = 0; i < ids.length; i += 200) {
            const { data: probs } = await supabaseAdmin.from("problems").select("id, category_level1").in("id", ids.slice(i, i + 200));
            for (const p of (probs || []) as { id: string; category_level1: number | null }[]) if (p.category_level1 === field) inField.add(p.id);
        }
        logs = logs.filter((l) => l.problem_id && inField.has(l.problem_id));
    }
    const by = new Map<string, Ranked>();
    for (const l of logs) {
        const r = by.get(l.user_id) ?? { userId: l.user_id, rp: 0, solved: 0 };
        r.rp += Number(l.rp_change);
        r.solved = (r.solved ?? 0) + 1;
        by.set(l.user_id, r);
    }
    return [...by.values()];
}

const cachedRanking = unstable_cache(
    async (period: LeaderPeriod, field: number | null, since: string) => {
        const [list, staff] = await Promise.all([period === "week" ? rankWeek(field, since) : rankAll(field), staffIds()]);
        return withRanks(list.filter((r) => !staff.has(r.userId) && r.rp > 0));
    },
    ["leaderboard-v1"],
    { revalidate: 300, tags: ["leaderboard"] },
);

const cachedFields = unstable_cache(
    async () => {
        const { data } = await supabaseAdmin.from("categories").select("category_id, name").eq("level", 1).order("category_id");
        return ((data || []) as { category_id: number; name: string }[]).map((c) => ({ id: c.category_id, name: c.name }));
    },
    ["leaderboard-fields-v1"],
    { revalidate: 3600 },
);

export async function getLeaderboard(period: LeaderPeriod, field: number | null, viewerId: string | null): Promise<LeaderBoard> {
    const weekStart = koreanWeekStart();
    const [ranking, fields] = await Promise.all([cachedRanking(period, field, period === "week" ? weekStart : ""), cachedFields()]);
    const top = ranking.slice(0, LIST_SIZE);
    const mine = viewerId ? ranking.find((r) => r.userId === viewerId) ?? null : null;
    const ids = [...new Set([...top.map((r) => r.userId), ...(mine ? [mine.userId] : [])])];

    // Names, photos, Level and overall tier for the people shown
    const people = new Map<string, { name: string; image: string | null }>();
    const totals = new Map<string, { xp: number; rp: number }>();
    if (ids.length) {
        const [usersRes, statsRes] = await Promise.all([
            supabaseAdmin.schema("next_auth").from("users").select("id, nickname, image").in("id", ids),
            supabaseAdmin.from("user_stats").select("user_id, total_xp, ranking_points").in("user_id", ids),
        ]);
        for (const u of (usersRes.data || []) as { id: string; nickname: string | null; image: string | null }[]) {
            // Nickname only, never the real name from Google (same rule as Community, 2026-12-26)
            people.set(u.id, { name: u.nickname?.trim() || "Anonymous Mathlete", image: u.image ?? null });
        }
        for (const s of (statsRes.data || []) as { user_id: string; total_xp: number | null; ranking_points: number | null }[]) {
            totals.set(s.user_id, { xp: Number(s.total_xp || 0), rp: Number(s.ranking_points || 0) });
        }
    }
    const toRow = (r: Ranked & { rank: number }): LeaderRow => {
        const p = people.get(r.userId);
        const t = totals.get(r.userId) ?? { xp: 0, rp: 0 };
        return { rank: r.rank, name: p?.name ?? "Anonymous Mathlete", image: p?.image ?? null, level: calculateLevel(t.xp), tier: calculateTier(t.rp), rp: r.rp, solved: r.solved, me: r.userId === viewerId };
    };
    return { period, field, weekStart, fields, rows: top.map(toRow), me: mine ? toRow(mine) : null, ranked: ranking.length };
}
