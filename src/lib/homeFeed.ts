// The Home page's content for one signed-in student (GET /api/home). Server only.
//
// Built from the shared problem list (src/lib/problemCatalog.ts, kept for a minute) and the student's own rows,
// read together in one round. The page gets only what it shows; the problem window reads a problem when opened.
//
// Recommendations aim at a difficulty per field, not one number for everything:
//   1. at least 2 problems solved in the field: their average difficulty + 1
//   2. else the level chosen for the field when signing up (1-10)
//   3. else overall: 3+ problems solved → their average + 1, else the average chosen level, else 3
// Five ladders are picked: 3 in the student's fields at their level, 1 a step up, 1 in a field they have not tried.
// When a kind has nothing to offer, the next best ladders fill the gap.
import { supabaseAdmin } from "@/lib/supabase-admin";
import { publicClient } from "@/lib/visibility";
import { loadCatalog, type CatalogRow } from "@/lib/problemCatalog";
import { WEEKLY_XP_GOAL, calculateTier, koreanDay, koreanWeekStart, liveStreak } from "@/lib/progression";
import { authors } from "@/lib/communityServer";
import type {
    CommunityNote, CommunityPostLink, ContinueItem, FeedLadder, FeedPick, FieldInfo, HomeFeed, MyLadder, QueueEntry, RetryItem,
} from "@/lib/homeFeedTypes";

const HEAVY_USER_SOLVED = 15;
const PICKS = 5;
const PER_FIELD = 2;
const DAILY_GOAL = 1;
const DAY_MS = 86_400_000;

type Sub = { problem_id: string; is_correct: boolean; created_at: string };
type Start = { problem_id: string; created_at: string };

const clamp = (n: number) => Math.min(10, Math.max(1, Math.round(n)));
const avg = (ns: number[]) => ns.reduce((a, b) => a + b, 0) / ns.length;

function data<T>(res: { data: unknown; error: { message: string } | null }, what: string): T[] {
    if (res.error) {
        console.error(`Home feed: ${what}:`, res.error.message);
        return [];
    }
    return (res.data || []) as T[];
}

export async function buildHomeFeed(userId: string, email: string | null | undefined): Promise<HomeFeed> {
    const [catalog, subsRes, startsRes, statsRes, catStatsRes, fieldsRes, queueRes, accountRes, unreadRes, notesRes, weekXpRes] = await Promise.all([
        loadCatalog(),
        supabaseAdmin.from("user_submissions").select("problem_id, is_correct, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(5000),
        supabaseAdmin.from("user_starts").select("problem_id, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(5000),
        supabaseAdmin.from("user_stats").select("current_streak, longest_streak, last_activity_date, problems_solved").eq("user_id", userId).maybeSingle(),
        supabaseAdmin.from("user_category_stats").select("category_level1_id, ranking_points").eq("user_id", userId),
        supabaseAdmin.from("categories").select("category_id, name").eq("level", 1).order("category_id"),
        supabaseAdmin.from("user_queue").select("problem_id, created_at").eq("user_id", userId).order("created_at", { ascending: true }),
        email
            ? supabaseAdmin.schema("next_auth").from("users").select("interested_categories, category_levels").eq("email", email).maybeSingle()
            : Promise.resolve({ data: null, error: null }),
        supabaseAdmin.from("community_notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).is("read_at", null),
        supabaseAdmin.from("community_notifications").select("id, kind, post_id, comment_id, actor_id, created_at, read_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(3),
        // XP earned by solving since Monday 00:00 Korea time, for the weekly goal (2026-12-30)
        supabaseAdmin.from("activity_logs").select("xp_change").eq("user_id", userId).eq("action_type", "SOLVE_CORRECT").gte("created_at", koreanWeekStart()).limit(2000),
    ]);
    const weekXp = data<{ xp_change: number | null }>(weekXpRes, "week xp").reduce((n, r) => n + Math.max(0, Number(r.xp_change || 0)), 0);

    const subs = data<Sub>(subsRes, "submissions");
    const starts = data<Start>(startsRes, "starts");
    const stats = (statsRes.data || null) as { current_streak: number | null; longest_streak: number | null; last_activity_date: string | null; problems_solved: number | null } | null;
    const catStats = data<{ category_level1_id: number; ranking_points: number | null }>(catStatsRes, "category stats");
    const fieldList = data<{ category_id: number; name: string }>(fieldsRes, "categories");
    const queued = data<{ problem_id: string }>(queueRes, "queue");
    const account = (accountRes.data || null) as { interested_categories: string[] | null; category_levels: Record<string, number> | null } | null;

    const rowById = new Map(catalog.rows.map((r) => [r.id, r]));
    const today = koreanDay();

    // --- The student's history ------------------------------------------------------------------------------------
    const solved = new Set<string>();
    const wrong = new Map<string, { count: number; last: string }>();
    const lastActive = new Map<string, string>(); // problem id -> latest start or answer
    const touch = (id: string, at: string) => {
        if ((lastActive.get(id) ?? "") < at) lastActive.set(id, at);
    };
    let solvedToday = 0;
    const solvedTodayIds = new Set<string>();
    for (const s of subs) {
        touch(s.problem_id, s.created_at);
        if (s.is_correct) {
            solved.add(s.problem_id);
            if (koreanDay(new Date(s.created_at).getTime()) === today && !solvedTodayIds.has(s.problem_id)) {
                solvedTodayIds.add(s.problem_id);
                solvedToday++;
            }
        } else {
            const w = wrong.get(s.problem_id) ?? { count: 0, last: "" };
            w.count++;
            if (w.last < s.created_at) w.last = s.created_at;
            wrong.set(s.problem_id, w);
        }
    }
    for (const s of starts) touch(s.problem_id, s.created_at);

    // --- Ladders ---------------------------------------------------------------------------------------------------
    const groups = new Map<string, CatalogRow[]>();
    for (const r of catalog.rows) {
        if (r.stepLabel === null) continue;
        if (!groups.has(r.groupId)) groups.set(r.groupId, []);
        groups.get(r.groupId)!.push(r);
    }
    const ladders = new Map<string, { feed: FeedLadder; rows: CatalogRow[]; root: CatalogRow; lastActive: string }>();
    for (const [rootId, rows] of groups) {
        const root = rows.find((r) => r.isChallenge);
        if (!root) continue;
        rows.sort((a, b) => (a.stepPos ?? 0) - (b.stepPos ?? 0));
        const steps = rows.map((r) => ({ id: r.id, label: r.stepLabel!, difficulty: r.difficulty, solved: solved.has(r.id) }));
        ladders.set(rootId, {
            feed: {
                id: rootId,
                name: root.name,
                topic: root.topic,
                categoryPath: root.categoryPath,
                steps,
                solvedCount: steps.filter((s) => s.solved).length,
                next: steps.find((s) => !s.solved) ?? null,
            },
            rows,
            root,
            lastActive: rows.reduce((m, r) => ((lastActive.get(r.id) ?? "") > m ? lastActive.get(r.id)! : m), ""),
        });
    }
    const ladderOf = (problemId: string) => {
        const r = rowById.get(problemId);
        return r ? ladders.get(r.groupId) : undefined;
    };
    const inProgress = (l: { feed: FeedLadder; lastActive: string }) => l.feed.next !== null && (l.feed.solvedCount > 0 || l.lastActive !== "");

    // --- Fields and the difficulty aimed at in each -----------------------------------------------------------------
    const interests = new Set((account?.interested_categories || []).filter(Boolean));
    const chosen = account?.category_levels || {};
    const chosenValues = Object.values(chosen).filter((n) => typeof n === "number" && n > 0);
    const solvedRows = [...solved].map((id) => rowById.get(id)).filter((r): r is CatalogRow => !!r);
    const overall =
        solvedRows.length >= 3 ? clamp(avg(solvedRows.map((r) => r.difficulty)) + 1)
            : chosenValues.length ? clamp(avg(chosenValues))
                : 3;
    const targetOf = (field: string): { target: number; from: FieldInfo["targetFrom"] } => {
        const inField = solvedRows.filter((r) => r.topic === field);
        if (inField.length >= 2) return { target: clamp(avg(inField.map((r) => r.difficulty)) + 1), from: "solved" };
        if (typeof chosen[field] === "number" && chosen[field] > 0) return { target: clamp(chosen[field]), from: "chosen" };
        return { target: overall, from: "default" };
    };

    const answeredBy = new Map<string, { answered: number; correct: number; solved: Set<string> }>();
    for (const s of subs) {
        const r = rowById.get(s.problem_id);
        if (!r) continue;
        const e = answeredBy.get(r.topic) ?? { answered: 0, correct: 0, solved: new Set<string>() };
        e.answered++;
        if (s.is_correct) { e.correct++; e.solved.add(s.problem_id); }
        answeredBy.set(r.topic, e);
    }
    const rpByField = new Map(catStats.map((c) => [c.category_level1_id, Number(c.ranking_points || 0)]));
    const topics = new Set(catalog.topics);
    let fields: FieldInfo[] = fieldList
        // Fields with problems to solve, or with points already (an interest with no problems yet is left out)
        .filter((f) => topics.has(f.name) || (rpByField.get(f.category_id) ?? 0) > 0)
        .map((f) => {
            const e = answeredBy.get(f.name);
            const t = targetOf(f.name);
            const rp = rpByField.get(f.category_id) ?? 0;
            return {
                id: f.category_id,
                name: f.name,
                rp,
                tier: calculateTier(rp),
                chosenLevel: typeof chosen[f.name] === "number" ? chosen[f.name] : null,
                target: t.target,
                targetFrom: t.from,
                solved: e?.solved.size ?? 0,
                answered: e?.answered ?? 0,
                accuracy: e?.answered ? Math.round((e.correct / e.answered) * 100) : null,
                interested: interests.has(f.name),
                weakest: false,
            };
        });
    const rated = fields.filter((f) => f.answered >= 2 && f.accuracy !== null && f.accuracy < 100);
    if (rated.length > 0) {
        const weakest = rated.reduce((w, f) => (f.accuracy! < w.accuracy! || (f.accuracy === w.accuracy && f.rp < w.rp) ? f : w));
        fields = fields.map((f) => (f.id === weakest.id ? { ...f, weakest: true } : f));
    }
    fields.sort((a, b) => Number(b.interested) - Number(a.interested) || b.rp - a.rp || b.answered - a.answered || a.name.localeCompare(b.name));
    const triedFields = new Set([...lastActive.keys()].map((id) => rowById.get(id)?.topic).filter(Boolean));

    // --- Continue: the problem last opened and not solved, else the next step of a ladder in progress ---------------
    const resume = starts.find((s) => rowById.has(s.problem_id) && !solved.has(s.problem_id));
    const activeLadders = [...ladders.values()].filter(inProgress).sort((a, b) => b.lastActive.localeCompare(a.lastActive));

    // --- Recommendations ------------------------------------------------------------------------------------------
    const continueLadderId = resume ? rowById.get(resume.problem_id)?.groupId : activeLadders[0]?.feed.id;
    const candidates = [...ladders.values()]
        .filter((l) => l.feed.next !== null && !inProgress(l) && l.feed.id !== continueLadderId)
        .map((l) => {
            const field = l.feed.topic;
            const { target, from } = targetOf(field);
            const entry = l.feed.next!.difficulty;
            const interested = interests.size === 0 || interests.has(field);
            const popularity = l.root.solvedBy + l.root.likes;
            const score = (interested ? 3 : 0) - Math.abs(entry - target) * 0.8 + Math.log1p(popularity) * 0.3;
            return { l, field, target, from, entry, interested, score };
        })
        .sort((a, b) => b.score - a.score);

    const picks: FeedPick[] = [];
    const used = new Set<string>();
    const perField = new Map<string, number>();
    const take = (c: (typeof candidates)[number], kind: FeedPick["kind"], reasons: string[]) => {
        used.add(c.l.feed.id);
        perField.set(c.field, (perField.get(c.field) ?? 0) + 1);
        picks.push({ ladder: c.l.feed, kind, reasons });
    };
    const levelText = (c: (typeof candidates)[number]) => (c.from === "default" ? `Level ${c.target}` : `Your level ${c.target}`);

    // 3 at the student's level in their fields, at most 2 from one field
    for (const c of candidates) {
        if (picks.length >= 3) break;
        if (!c.interested || Math.abs(c.entry - c.target) > 1 || (perField.get(c.field) ?? 0) >= PER_FIELD) continue;
        take(c, "level", [interests.has(c.field) ? `Matches ${c.field}` : c.field, levelText(c)]);
    }
    // 1 a step up
    const stretch = candidates.find((c) => !used.has(c.l.feed.id) && c.entry >= c.target + 1 && c.entry <= c.target + 2);
    if (stretch) take(stretch, "stretch", [stretch.field, "One step up"]);
    // 1 in a field not tried yet and not among the interests
    const explore = candidates
        .filter((c) => !used.has(c.l.feed.id) && !triedFields.has(c.field) && !interests.has(c.field))
        .sort((a, b) => Math.abs(a.entry - a.target) - Math.abs(b.entry - b.target) || b.score - a.score)[0];
    if (explore) take(explore, "explore", [explore.field, "New field for you"]);
    // Fill up with the next best
    for (const c of candidates) {
        if (picks.length >= PICKS) break;
        if (used.has(c.l.feed.id) || (perField.get(c.field) ?? 0) >= PER_FIELD + 1) continue;
        take(c, "more", [interests.has(c.field) ? `Matches ${c.field}` : c.field, levelText(c)]);
    }
    for (const c of candidates) {
        if (picks.length >= PICKS) break;
        if (!used.has(c.l.feed.id)) take(c, "more", [c.field, levelText(c)]);
    }

    // --- Continue item ----------------------------------------------------------------------------------------------
    const solvedCount = Math.max(solved.size, Number(stats?.problems_solved || 0));
    const stage: HomeFeed["stage"] = solvedCount >= HEAVY_USER_SOLVED ? "heavy" : solvedCount === 0 && starts.length === 0 ? "new" : "regular";
    let cont: Omit<ContinueItem, "problem"> & { problemId: string } | null = null;
    if (resume) {
        const l = ladderOf(resume.problem_id);
        cont = { kind: "resume", problemId: resume.problem_id, ladder: l?.feed ?? null, stepLabel: rowById.get(resume.problem_id)?.stepLabel ?? null, startedAt: resume.created_at, reasons: [] };
    } else if (activeLadders[0]?.feed.next) {
        const l = activeLadders[0];
        cont = { kind: "ladder", problemId: l.feed.next!.id, ladder: l.feed, stepLabel: l.feed.next!.label, startedAt: null, reasons: [] };
    } else if (picks[0]?.ladder.next) {
        const p = picks.shift()!;
        cont = { kind: stage === "new" ? "first-step" : "recommended", problemId: p.ladder.next!.id, ladder: p.ladder, stepLabel: p.ladder.next!.label, startedAt: null, reasons: p.reasons };
    }
    let continueItem: ContinueItem | null = null;
    if (cont) {
        const row = rowById.get(cont.problemId)!;
        const anon = publicClient();
        const { data: full } = anon
            ? await anon.from("problems").select("content").eq("id", cont.problemId).maybeSingle()
            : { data: null };
        const { problemId, ...rest } = cont;
        continueItem = {
            ...rest,
            problem: { id: problemId, title: row.title, difficulty: row.difficulty, categoryPath: row.categoryPath, content: (full as { content: string | null } | null)?.content ?? null },
        };
    }
    const continueId = continueItem?.ladder?.id ?? null;

    // --- My ladders, Retry, Queue ----------------------------------------------------------------------------------
    const myLadders: MyLadder[] = activeLadders
        .filter((l) => l.feed.id !== continueId)
        .slice(0, 3)
        .map((l) => ({ ladder: l.feed, lastActiveAt: l.lastActive }));

    const retry: RetryItem[] = [...wrong.entries()]
        .filter(([id, w]) => !solved.has(id) && rowById.has(id) && id !== continueItem?.problem.id && koreanDay(new Date(w.last).getTime()) < today)
        .sort((a, b) => b[1].last.localeCompare(a[1].last))
        .slice(0, 3)
        .map(([id, w]) => {
            const r = rowById.get(id)!;
            return { id, name: r.name, stepLabel: r.stepLabel, difficulty: r.difficulty, topic: r.topic, wrongCount: w.count, lastTriedAt: w.last };
        });

    const queue: QueueEntry[] = [];
    const queuedLadders = new Set<string>();
    for (const q of queued) {
        const l = ladderOf(q.problem_id);
        if (!l || queuedLadders.has(l.feed.id)) continue;
        queuedLadders.add(l.feed.id);
        queue.push({ queuedId: q.problem_id, ladder: l.feed });
    }

    // --- Community: latest notes, and new posts about the problems the student is working on ------------------------
    const noteRows = data<{ id: string; kind: CommunityNote["kind"]; post_id: string | null; comment_id: string | null; actor_id: string | null; created_at: string; read_at: string | null }>(notesRes, "notifications");
    const workingOn = [...new Set([continueItem?.ladder, ...myLadders.map((m) => m.ladder)].filter((l): l is FeedLadder => !!l).flatMap((l) => l.steps.map((s) => s.id)))];
    const twoWeeksAgo = new Date(Date.now() - 14 * DAY_MS).toISOString();
    const [postsRes, noteTitlesRes, names] = await Promise.all([
        workingOn.length
            ? supabaseAdmin.from("community_posts").select("id, title, problem_id, created_at, comments_count")
                .in("problem_id", workingOn.slice(0, 200)).neq("author_id", userId).is("deleted_at", null).is("hidden_at", null)
                .gte("created_at", twoWeeksAgo).order("created_at", { ascending: false }).limit(3)
            : Promise.resolve({ data: [], error: null }),
        noteRows.some((n) => n.post_id)
            ? supabaseAdmin.from("community_posts").select("id, title").in("id", noteRows.map((n) => n.post_id).filter((x): x is string => !!x))
            : Promise.resolve({ data: [], error: null }),
        authors(noteRows.map((n) => n.actor_id || "").filter(Boolean)),
    ]);
    const noteTitles = new Map(data<{ id: string; title: string }>(noteTitlesRes, "note posts").map((p) => [p.id, p.title]));
    const notes: CommunityNote[] = noteRows.map((n) => ({
        id: n.id,
        kind: n.kind,
        postId: n.post_id,
        commentId: n.comment_id,
        postTitle: (n.post_id && noteTitles.get(n.post_id)) || "a post",
        actorName: n.kind === "hidden" ? null : n.actor_id ? names.get(n.actor_id)?.name ?? "Member" : null,
        createdAt: n.created_at,
        read: !!n.read_at,
    }));
    const posts: CommunityPostLink[] = data<{ id: string; title: string; problem_id: string; created_at: string; comments_count: number | null }>(postsRes, "posts").map((p) => ({
        postId: p.id,
        title: p.title,
        problemName: ladderOf(p.problem_id)?.feed.name ?? rowById.get(p.problem_id)?.name ?? "",
        createdAt: p.created_at,
        commentsCount: p.comments_count ?? 0,
    }));

    // --- New ladders: added in the last 7 days, else the latest three -----------------------------------------------
    const byNewest = [...ladders.values()].sort((a, b) => b.root.groupCreated.localeCompare(a.root.groupCreated));
    const sevenDays = new Date(Date.now() - 7 * DAY_MS).toISOString();
    const thisWeek = byNewest.filter((l) => l.root.groupCreated >= sevenDays);
    const newLadders = {
        thisWeek: thisWeek.length > 0,
        items: (thisWeek.length ? thisWeek : byNewest).slice(0, 3).map((l) => ({ ladder: l.feed, addedAt: l.root.groupCreated })),
    };

    const lastDay = stats?.last_activity_date ?? null;
    return {
        stage,
        hasInterests: interests.size > 0 || chosenValues.length > 0,
        startedAny: starts.length > 0,
        solvedCount,
        continue: continueItem,
        forYou: picks,
        myLadders,
        retry,
        queue,
        today: {
            solvedToday,
            goal: DAILY_GOAL,
            weekXp,
            weekGoal: WEEKLY_XP_GOAL,
            currentStreak: liveStreak(lastDay, Number(stats?.current_streak || 0)),
            longestStreak: Number(stats?.longest_streak || 0),
            activeToday: lastDay === today,
        },
        fields,
        community: { unread: unreadRes.count ?? 0, notes, posts },
        newLadders,
        ladderCount: ladders.size,
    };
}
