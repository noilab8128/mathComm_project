import { NextResponse } from 'next/server';
import { adminRead } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { apiErrorMessage } from '@/lib/verification';
import { allVisibleIds } from '@/lib/visibility';
import { CHECK_WORKFLOWS, githubSettings, latestRun, workflowState } from '@/lib/githubActions';

// GET /api/admin/overview -> the admin home page: where every problem is in the pipeline (generated → hidden → checked
// → reviewed → visible), what needs attention, and whether the nightly jobs run. Admins only. Counts only, no answers.

const REVIEW_STATUSES = ['pending', 'needs_recheck', 'changes_requested', 'rejected', 'approved'] as const;
const AUTO_STATUSES = ['passed', 'warning', 'failed', 'unverified'] as const;
const LADDER_STATUSES = ['draft', 'uploaded', 'failed_checks', 'failed_upload'] as const;
const GENERATION = { file: 'generate-problems.yml', name: 'Problem generation' };
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const MONTH_MS = 30 * 24 * 60 * 60 * 1000;

/** The generation tables (supabase/sql/problem_generation.sql) may not exist yet. */
function isMissingTable(error: { code?: string } | null) {
    return !!error && (error.code === '42P01' || error.code === 'PGRST205' || error.code === '42703');
}

async function count(table: string, filter: (q: any) => any = (q) => q, schema = 'public') { // eslint-disable-line @typescript-eslint/no-explicit-any
    const base = schema === 'public' ? supabaseAdmin.from(table) : supabaseAdmin.schema(schema).from(table);
    const { count: n, error } = await filter(base.select('*', { count: 'exact', head: true }));
    if (error) throw error;
    return n ?? 0;
}

async function workflow(cfg: { token: string; repo: string } | null, file: string) {
    if (!cfg) return { state: 'not_configured', run: null };
    try {
        const [state, run] = await Promise.all([
            workflowState(cfg.token, cfg.repo, file),
            latestRun(cfg.token, cfg.repo, file).catch(() => null),
        ]);
        return { state, run };
    } catch {
        // 404 until the workflow file is on the default branch (problem generation is on develop only for now)
        return { state: 'not_available', run: null };
    }
}

/** Generated ladders (automatic problem generation) by status and the last run, asked together; null when the
 *  generation tables do not exist yet. */
async function generationInfo() {
    const [probe, ladders, lastRun] = await Promise.all([
        supabaseAdmin.from('generated_ladders').select('id', { count: 'exact', head: true }),
        Promise.all(LADDER_STATUSES.map(async (s) => [s, await count('generated_ladders', (q) => q.eq('status', s))] as const))
            .then((v) => ({ v }), (e) => ({ e })),
        supabaseAdmin.from('generation_runs').select('status, started_at, dry_run').order('started_at', { ascending: false }).limit(1),
    ]);
    if (isMissingTable(probe.error)) return null;
    if (probe.error) throw probe.error;
    if ('e' in ladders) throw ladders.e;
    if (lastRun.error) throw lastRun.error;
    const r = lastRun.data?.[0];
    return {
        ladders: Object.fromEntries(ladders.v) as Record<string, number>,
        lastRun: r ? { status: r.status as string, startedAt: r.started_at as string, dryRun: r.dry_run as boolean } : null,
    };
}

// Everything is asked at once and the admin role is checked while it runs (adminRead): one wait for the database
// instead of five in a row (2026-12-20, the site's server is far from the database).
export async function GET() {
    try {
        const res = await adminRead(load);
        if (!res) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
        return NextResponse.json(res.data);
    } catch (e) {
        console.error('Admin overview failed:', e);
        return NextResponse.json({ error: apiErrorMessage(e, 'Failed to load the overview') }, { status: 500 });
    }
}

/** Sharing in the last 30 days (supabase/sql/share_events.sql); null until that table exists */
async function sharingInfo(since: string) {
    const { data, error } = await supabaseAdmin.from('share_events').select('kind, channel, problem_id').gte('created_at', since).limit(20000);
    if (error) return null;
    const rows = (data || []) as { kind: string; channel: string; problem_id: string | null }[];
    const n = (kind: string) => rows.filter((r) => r.kind === kind).length;
    const visitsBy = new Map<string, number>();
    const perProblem = new Map<string, { shares: number; visits: number }>();
    for (const r of rows) {
        if (r.kind === 'visit') visitsBy.set(r.channel, (visitsBy.get(r.channel) ?? 0) + 1);
        if (!r.problem_id || r.kind === 'signup') continue;
        const p = perProblem.get(r.problem_id) ?? { shares: 0, visits: 0 };
        if (r.kind === 'share') p.shares += 1; else p.visits += 1;
        perProblem.set(r.problem_id, p);
    }
    const topIds = [...perProblem.entries()].sort((a, b) => b[1].visits + b[1].shares - (a[1].visits + a[1].shares)).slice(0, 3);
    const names = topIds.length
        ? ((await supabaseAdmin.from('problems').select('id, title, problem_no').in('id', topIds.map(([id]) => id))).data || []) as { id: string; title: string; problem_no: number | null }[]
        : [];
    return {
        shares: n('share'),
        visits: n('visit'),
        signups: n('signup'),
        topChannel: [...visitsBy.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
        top: topIds.map(([id, c]) => {
            const p = names.find((x) => x.id === id);
            return { title: p?.title ?? 'Problem', no: p?.problem_no ?? null, ...c };
        }),
    };
}

async function load() {
    const since = new Date(Date.now() - WEEK_MS).toISOString();
    const sinceDay = since.slice(0, 10); // user_stats.last_activity_date is a date
    const monthAgo = new Date(Date.now() - MONTH_MS).toISOString();
    const cfg = githubSettings();

    // Students in the last 7 days (30 for new accounts). The user_stats row is made with the first activity, so
    // "new" counts accounts that started solving, not sign-ups without any activity.
    const studentsPromise = Promise.all([
        count('user_stats', (q) => q.gte('last_activity_date', sinceDay)),
        count('user_stats', (q) => q.gte('created_at', monthAgo)),
        count('user_starts', (q) => q.gte('created_at', since)),
        count('user_submissions', (q) => q.gte('created_at', since)),
        count('user_submissions', (q) => q.gte('created_at', since).eq('is_correct', true)),
    ]);

    const [users, problems, visibleSet, statusRows, review, auto, newThisWeek, approvalsThisWeek, notices, jobs, waitingRes, generation, reports] = await Promise.all([
        count('users', (q) => q, 'next_auth'),
        count('problems'),
        allVisibleIds(),
        count('problem_verification_status'),
        Promise.all(REVIEW_STATUSES.map(async (s) => [s, await count('problem_verification_status', (q) => q.eq('review_status', s))] as const)),
        Promise.all(AUTO_STATUSES.map(async (s) => [s, await count('problem_verification_status', (q) => q.eq('auto_status', s))] as const)),
        count('problems', (q) => q.gte('created_at', since)),
        count('problem_reviews', (q) => q.eq('decision', 'approve').gte('created_at', since)),
        count('notices', (q) => q.eq('is_published', true)),
        Promise.all([
            workflow(cfg, CHECK_WORKFLOWS.regular.file).then((w) => ({ key: 'regular', name: CHECK_WORKFLOWS.regular.name, schedule: CHECK_WORKFLOWS.regular.schedule, href: '/admin/reviews/history', ...w })),
            workflow(cfg, CHECK_WORKFLOWS.ai.file).then((w) => ({ key: 'ai', name: CHECK_WORKFLOWS.ai.name, schedule: CHECK_WORKFLOWS.ai.schedule, href: '/admin/reviews/history', ...w })),
            workflow(cfg, GENERATION.file).then((w) => ({ key: 'generation', name: GENERATION.name, schedule: '1st and 15th of each month, 09:00 KST', href: '/admin/generation', ...w })),
        ]),
        // Problems waiting for review, to split them into hidden (new: students wait for these) and visible
        supabaseAdmin.from('problem_verification_status').select('problem_id').in('review_status', ['pending', 'needs_recheck']).limit(10000),
        generationInfo(),
        // Open Community reports; null when the table is not there yet (supabase/sql/community_round2.sql)
        supabaseAdmin.from('community_reports').select('id', { count: 'exact', head: true }).eq('status', 'open'),
    ]);
    const sharing = await sharingInfo(monthAgo);
    if (waitingRes.error) throw waitingRes.error;
    const [active7, new30, starts7, submissions7, correct7] = await studentsPromise;
    const visible = visibleSet ? visibleSet.size : null;
    const waitingHidden = visibleSet ? (waitingRes.data || []).filter((r) => !visibleSet.has(r.problem_id)).length : null;

    const communityReports = reports.error ? null : reports.count ?? 0;

    return {
        communityReports,
        sharing,
        users,
        notices,
        problems: { total: problems, visible, hidden: visible === null ? null : problems - visible, notChecked: Math.max(0, problems - statusRows) },
        review: { ...Object.fromEntries(review), waitingHidden },
        auto: Object.fromEntries(auto),
        week: { newProblems: newThisWeek, approvals: approvalsThisWeek },
        students: { active7, new30, starts7, submissions7, correct7 },
        generation,
        jobs,
    };
}
