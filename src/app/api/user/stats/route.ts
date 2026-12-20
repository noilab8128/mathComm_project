import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
// Service key: this route reads only the signed-in user's rows, and these tables are not readable with the public key.
import { supabaseAdmin } from '@/lib/supabase-admin';
import { allVisibleIds } from '@/lib/visibility';
import { TIERS, calculateTier, liveStreak } from '@/lib/progression';
import { getDifficultyLabel } from '@/lib/supabase';

// GET /api/user/stats -> the Stats page (rewritten 2026-12-20). Real records only: until then the page showed fixed
// example numbers (12,450 XP, 8-day streak, 89.5 %, 45/50 ...) to everyone, and the example object was changed in
// place between requests.
//   summary      level and XP to the next level, rating and points to the next tier, solved / opened, accuracy, streak
//   fields       per top-level field: rating and tier, solved, accuracy, the starting level the student chose
//   radar        per field: tier step (0 = Bronze III ... 12 = Master, with the part toward the next tier)
//   growth       per field: rating over time (from activity_logs: points earned by first correct answers)
//   difficulty   Easy / Medium / Hard / Olympiad: solved / opened
//   ladders      ladders the student has started: steps solved / steps, Challenge solved
//   activity     answers and problems opened per day (Korean dates), last 52 weeks
//   recent       last 10 answers
// Two waits for the database: the student's own rows, then the problems they touched.

const DAY_MS = 24 * 60 * 60 * 1000;
const KST_MS = 9 * 60 * 60 * 1000;
const ACTIVITY_DAYS = 52 * 7;
const kstDate = (iso: string | number | Date) => new Date(new Date(iso).getTime() + KST_MS).toISOString().slice(0, 10);

type Sub = { problem_id: string | null; is_correct: boolean | null; created_at: string };
type Start = { problem_id: string; created_at: string };
type Log = { problem_id: string | null; rp_change: number | null; xp_change: number | null; created_at: string };
type Problem = { id: string; title: string; difficulty: number | null; category_level1: number | null };
type Link = { parent_problem_id: string; child_problem_id: string };

/** Tier step for the radar: 0 = Bronze III ... 12 = Master, plus the part of the way to the next tier */
function tierStep(rp: number) {
    let i = 0;
    while (i + 1 < TIERS.length && rp >= TIERS[i + 1].minRP) i++;
    const next = TIERS[i + 1];
    const part = next ? (rp - TIERS[i].minRP) / (next.minRP - TIERS[i].minRP) : 0;
    return Math.round((i + part) * 100) / 100;
}

function rows<T>(res: { data: unknown; error: { message: string } | null }, what: string): T[] {
    if (res.error) throw new Error(`${what}: ${res.error.message}`);
    return (res.data || []) as T[];
}

export async function GET() {
    try {
        const session = await getServerSession(authOptions);
        const userId = session?.user?.id;
        if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

        // 1. The student's own rows, the field names and the ladder links, all at once
        const [statsRes, subsRes, startsRes, logsRes, catStatsRes, levelsRes, fieldsRes, linksRes] = await Promise.all([
            supabaseAdmin.from('user_stats').select('*').eq('user_id', userId).maybeSingle(),
            supabaseAdmin.from('user_submissions').select('problem_id, is_correct, created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(5000),
            supabaseAdmin.from('user_starts').select('problem_id, created_at').eq('user_id', userId).limit(5000),
            supabaseAdmin.from('activity_logs').select('problem_id, rp_change, xp_change, created_at').eq('user_id', userId).order('created_at', { ascending: true }).limit(10000),
            supabaseAdmin.from('user_category_stats').select('category_level1_id, ranking_points, tier').eq('user_id', userId),
            supabaseAdmin.from('vw_user_category_levels').select('category_id, level_score').eq('user_id', userId),
            supabaseAdmin.from('categories').select('category_id, name').eq('level', 1).order('category_id'),
            supabaseAdmin.from('problem_hierarchies').select('parent_problem_id, child_problem_id').limit(20000),
        ]);
        if (statsRes.error) throw new Error(`user_stats: ${statsRes.error.message}`);
        const subs = rows<Sub>(subsRes, 'user_submissions');
        const starts = rows<Start>(startsRes, 'user_starts');
        const logs = rows<Log>(logsRes, 'activity_logs');
        const catStats = rows<{ category_level1_id: number; ranking_points: number | null; tier: string | null }>(catStatsRes, 'user_category_stats');
        // The chosen starting levels are optional (the view may not exist everywhere)
        const levels = levelsRes.error ? [] : ((levelsRes.data || []) as { category_id: number; level_score: number | null }[]);
        const fields = rows<{ category_id: number; name: string }>(fieldsRes, 'categories');
        const links = rows<Link>(linksRes, 'problem_hierarchies');

        // Ladders: walk parent links up to the top problem, and down for its members
        const parentOf = new Map<string, string>();
        const childrenOf = new Map<string, string[]>();
        for (const l of links) {
            if (!parentOf.has(l.child_problem_id)) parentOf.set(l.child_problem_id, l.parent_problem_id);
            childrenOf.set(l.parent_problem_id, [...(childrenOf.get(l.parent_problem_id) || []), l.child_problem_id]);
        }
        const rootOf = (id: string) => {
            const seen = new Set([id]);
            let cur = id;
            while (parentOf.has(cur) && !seen.has(parentOf.get(cur)!)) { cur = parentOf.get(cur)!; seen.add(cur); }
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
                stack.push(...(childrenOf.get(id) || []));
            }
            return out;
        };

        const touched = new Set<string>();
        for (const s of subs) if (s.problem_id) touched.add(s.problem_id);
        for (const s of starts) if (s.problem_id) touched.add(s.problem_id);
        for (const l of logs) if (l.problem_id) touched.add(l.problem_id);
        const ladderRoots = new Set<string>();
        for (const id of touched) { const r = rootOf(id); if (childrenOf.has(r)) ladderRoots.add(r); }
        const needed = new Set<string>(touched);
        for (const r of ladderRoots) for (const m of membersOf(r)) needed.add(m);

        // 2. The problems the student touched (and the rest of their ladders), and which students can see
        const ids = [...needed];
        const problemParts: Problem[] = [];
        const CHUNK = 150;
        const [parts, visible] = await Promise.all([
            Promise.all(Array.from({ length: Math.ceil(ids.length / CHUNK) }, (_, i) =>
                supabaseAdmin.from('problems').select('id, title, difficulty, category_level1').in('id', ids.slice(i * CHUNK, (i + 1) * CHUNK)))),
            ids.length ? allVisibleIds() : Promise.resolve(new Set<string>()),
        ]);
        for (const p of parts) problemParts.push(...rows<Problem>(p, 'problems'));
        const problems = new Map(problemParts.map((p) => [p.id, p]));
        const isVisible = (id: string) => (visible ? visible.has(id) : true);

        // Solved / opened / accuracy
        const solved = new Set(subs.filter((s) => s.is_correct && s.problem_id).map((s) => s.problem_id!));
        const opened = new Set([...touched].filter((id) => problems.has(id)));
        const answered = subs.length;
        const correct = subs.filter((s) => s.is_correct).length;

        // Summary
        const st = (statsRes.data || {}) as Record<string, number | string | null>;
        const xp = Number(st.total_xp || 0);
        const level = Number(st.current_level || 1);
        const rp = Number(st.ranking_points || 0);
        const tier = calculateTier(rp);
        const tierIndex = TIERS.findIndex((t) => t.name === tier);
        const nextTier = TIERS[tierIndex + 1] || null;
        const summary = {
            xp,
            level,
            levelStartXp: Math.pow(level - 1, 2) * 100,
            nextLevelXp: Math.pow(level, 2) * 100,
            rp,
            tier,
            tierStartRp: TIERS[Math.max(0, tierIndex)].minRP,
            nextTier: nextTier ? { name: nextTier.name, minRp: nextTier.minRP } : null,
            solved: solved.size,
            opened: opened.size,
            answered,
            accuracy: answered ? Math.round((correct / answered) * 1000) / 10 : null,
            currentStreak: liveStreak(st.last_activity_date as string | null, Number(st.current_streak || 0)),
            longestStreak: Number(st.longest_streak || 0),
            lastActive: (st.last_activity_date as string | null) || null,
        };

        // Fields: rating, solved, accuracy, chosen starting level
        const fieldName = new Map(fields.map((f) => [f.category_id, f.name]));
        const statByField = new Map(catStats.map((c) => [c.category_level1_id, c]));
        const chosenByField = new Map(levels.map((l) => [l.category_id, l.level_score]));
        const fieldOf = (pid: string | null) => (pid ? problems.get(pid)?.category_level1 ?? null : null);
        const perField = new Map<number, { solved: Set<string>; answered: number; correct: number }>();
        for (const s of subs) {
            const f = fieldOf(s.problem_id);
            if (f == null) continue;
            const e = perField.get(f) || { solved: new Set<string>(), answered: 0, correct: 0 };
            e.answered++;
            if (s.is_correct) { e.correct++; e.solved.add(s.problem_id!); }
            perField.set(f, e);
        }
        const fieldRows = fields.map((f) => {
            const stat = statByField.get(f.category_id);
            const e = perField.get(f.category_id);
            const fieldRp = Number(stat?.ranking_points || 0);
            return {
                id: f.category_id,
                name: f.name,
                rp: fieldRp,
                tier: calculateTier(fieldRp),
                step: tierStep(fieldRp),
                solved: e?.solved.size || 0,
                answered: e?.answered || 0,
                accuracy: e?.answered ? Math.round((e.correct / e.answered) * 1000) / 10 : null,
                chosenLevel: chosenByField.get(f.category_id) ?? null,
            };
        });

        // Growth: each field's rating after every day with points (activity_logs, problems' fields)
        const growthByDate = new Map<string, Record<string, number>>();
        const running = new Map<string, number>();
        for (const l of logs) {
            const f = fieldOf(l.problem_id);
            const gain = Number(l.rp_change || 0);
            if (f == null || !gain) continue;
            const name = fieldName.get(f);
            if (!name) continue;
            running.set(name, (running.get(name) || 0) + gain);
            const day = kstDate(l.created_at);
            growthByDate.set(day, Object.fromEntries(running));
        }
        const growth = [...growthByDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ date, ...v }));

        // Difficulty bands: solved / opened (problems students can see)
        const bands = ['Easy', 'Medium', 'Hard', 'Olympiad'];
        const difficulty = bands.map((name) => {
            const inBand = (id: string) => getDifficultyLabel(problems.get(id)?.difficulty || 1) === name;
            return {
                name,
                opened: [...opened].filter(inBand).length,
                solved: [...solved].filter((id) => problems.has(id) && inBand(id)).length,
            };
        });

        // Ladders started: steps solved / steps (visible ones), Challenge solved; most recent first
        const lastTouch = new Map<string, string>();
        for (const s of [...subs, ...starts]) {
            if (!s.problem_id) continue;
            const r = rootOf(s.problem_id);
            if (!ladderRoots.has(r)) continue;
            if ((lastTouch.get(r) || '') < s.created_at) lastTouch.set(r, s.created_at);
        }
        const ladders = [...ladderRoots]
            .map((root) => {
                const members = membersOf(root).filter((id) => problems.has(id) && isVisible(id));
                return {
                    id: root,
                    title: (problems.get(root)?.title || 'Ladder').replace(/\s+—\s+Challenge$/i, ''),
                    steps: members.length,
                    solved: members.filter((id) => solved.has(id)).length,
                    challengeSolved: solved.has(root),
                    lastActive: lastTouch.get(root) || null,
                };
            })
            .filter((l) => l.steps > 0)
            .sort((a, b) => (b.lastActive || '').localeCompare(a.lastActive || ''));

        // Activity: answers and problems opened per Korean day, last 52 weeks (oldest first)
        const perDay = new Map<string, { answers: number; opened: number }>();
        for (const s of subs) { const d = kstDate(s.created_at); const e = perDay.get(d) || { answers: 0, opened: 0 }; e.answers++; perDay.set(d, e); }
        for (const s of starts) { const d = kstDate(s.created_at); const e = perDay.get(d) || { answers: 0, opened: 0 }; e.opened++; perDay.set(d, e); }
        const today = kstDate(Date.now());
        const activity = Array.from({ length: ACTIVITY_DAYS }, (_, i) => {
            const date = new Date(Date.parse(`${today}T00:00:00Z`) - (ACTIVITY_DAYS - 1 - i) * DAY_MS).toISOString().slice(0, 10);
            const e = perDay.get(date) || { answers: 0, opened: 0 };
            return { date, ...e };
        });

        // Recent answers
        const recent = subs.slice(0, 10).map((s) => {
            const p = s.problem_id ? problems.get(s.problem_id) : undefined;
            return {
                title: p?.title || 'Problem',
                difficulty: p?.difficulty ?? null,
                correct: !!s.is_correct,
                at: s.created_at,
            };
        });

        return NextResponse.json({
            summary,
            fields: fieldRows,
            growth,
            difficulty,
            ladders,
            activity,
            today,
            recent,
        });
    } catch (error) {
        console.error('Error fetching stats:', error);
        return NextResponse.json({ error: 'Could not load your statistics.' }, { status: 500 });
    }
}
