import { NextResponse } from 'next/server';
import { requireReviewer } from '@/lib/auth';
import { isAdminRole } from '@/lib/roles';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { apiErrorMessage } from '@/lib/verification';
import { github, githubSettings, latestRun, setWorkflowEnabled, workflowState } from '@/lib/githubActions';
import { GENERATION_REF, GENERATION_WORKFLOW } from '@/lib/generation';
import { ladderMembers } from '@/lib/ladderReview';
import { ladderPart } from '@/lib/verification';

// GET  /api/admin/generation -> state of the problem generation: the workflow switch, recent runs, generated
//                               ladders, and counts of Drive papers and idea cards
// POST /api/admin/generation { action: "toggle", enabled: boolean }  -> turns the scheduled run on or off
//                            { action: "run", dryRun?: boolean }      -> starts a run now (dry run: no upload)
// Admins only. Docs: docs/PROBLEM_GENERATION.md §10. The GitHub token stays on the server (src/lib/githubActions.ts).

const SOURCE_STATUSES = ['new', 'done', 'skipped', 'duplicate', 'failed'] as const;

async function admin() {
    const who = await requireReviewer();
    return who && isAdminRole(who.role) ? who : null;
}

/** The tables of supabase/sql/problem_generation.sql are not there yet. */
function isMissingTable(error: { code?: string } | null) {
    return !!error && (error.code === '42P01' || error.code === 'PGRST205' || error.code === '42703');
}

async function count(table: string, filter: (q: any) => any = (q) => q) { // eslint-disable-line @typescript-eslint/no-explicit-any
    const { count: n, error } = await filter(supabaseAdmin.from(table).select('*', { count: 'exact', head: true }));
    if (error) throw error;
    return n ?? 0;
}

/** Review progress of uploaded ladders, keyed by their root (Challenge) problem: how many of its problems are
 *  approved, wait for review, have a check warning or failure, and are visible to students. */
async function reviewProgress(rootIds: string[]) {
    const out = new Map<string, { problems: number; approved: number; waiting: number; flagged: number; visible: number }>();
    if (!rootIds.length) return out;
    const { data, error } = await supabaseAdmin.from('problems').select('id, title').in('id', rootIds);
    if (error) throw error;
    const ladderOf = new Map((data || []).map((p) => [p.id as string, ladderPart(p.title).ladder]));
    const members = await ladderMembers([...ladderOf.values()].filter(Boolean) as string[]);
    for (const [root, ladder] of ladderOf) {
        const list = ladder ? members.get(ladder) ?? [] : [];
        out.set(root, {
            problems: list.length,
            approved: list.filter((m) => m.reviewStatus === 'approved').length,
            waiting: list.filter((m) => m.reviewStatus === 'pending' || m.reviewStatus === 'needs_recheck' || m.reviewStatus === null).length,
            flagged: list.filter((m) => m.autoStatus === 'warning' || m.autoStatus === 'failed').length,
            visible: list.filter((m) => m.visible).length,
        });
    }
    return out;
}

export async function GET() {
    if (!(await admin())) return NextResponse.json({ error: 'Only admins can open problem generation.' }, { status: 403 });

    const cfg = githubSettings();
    const workflow = cfg
        ? await Promise.all([
            workflowState(cfg.token, cfg.repo, GENERATION_WORKFLOW.file),
            latestRun(cfg.token, cfg.repo, GENERATION_WORKFLOW.file).catch(() => null),
        ]).then(([state, run]) => ({ state, enabled: state === 'active', run }))
            .catch((e) => ({ state: 'unknown', enabled: false, run: null, error: apiErrorMessage(e, 'GitHub did not answer') }))
        : null;

    try {
        const runs = await supabaseAdmin.from('generation_runs').select('*').order('started_at', { ascending: false }).limit(10);
        if (isMissingTable(runs.error)) {
            return NextResponse.json({ configured: !!cfg, workflow: { ...GENERATION_WORKFLOW, ...workflow }, tablesMissing: true });
        }
        if (runs.error) throw runs.error;
        const ladders = await supabaseAdmin.from('generated_ladders')
            .select('id, ladder_key, name, source_ref, status, root_problem_id, cost_usd, created_at, errors:checks->errors, warnings:checks->warnings')
            .order('created_at', { ascending: false }).limit(40);
        if (ladders.error) throw ladders.error;

        const [sources, cardsTotal, cardsAuto, cardsReady, review] = await Promise.all([
            Promise.all(SOURCE_STATUSES.map(async (s) => [s, await count('source_files', (q) => q.eq('status', s))] as const)),
            count('idea_cards'),
            count('idea_cards', (q) => q.eq('origin', 'auto')),
            count('idea_cards', (q) => q.neq('status', 'used').eq('ladder_fit', 'good')),
            reviewProgress((ladders.data || []).map((l) => l.root_problem_id).filter(Boolean) as string[]),
        ]);

        return NextResponse.json({
            configured: !!cfg,
            workflow: { ...GENERATION_WORKFLOW, ...workflow },
            tablesMissing: false,
            runs: runs.data,
            ladders: (ladders.data || []).map((l) => ({ ...l, review: l.root_problem_id ? review.get(l.root_problem_id) ?? null : null })),
            sources: Object.fromEntries(sources),
            cards: { total: cardsTotal, auto: cardsAuto, readyGood: cardsReady },
        });
    } catch (e) {
        console.error('Generation status failed:', e);
        return NextResponse.json({ error: apiErrorMessage(e, 'Failed to read the problem generation state') }, { status: 500 });
    }
}

export async function POST(req: Request) {
    const who = await admin();
    if (!who) return NextResponse.json({ error: 'Only admins can change problem generation.' }, { status: 403 });

    const cfg = githubSettings();
    if (!cfg) return NextResponse.json({ error: 'GITHUB_DISPATCH_TOKEN is not set on the server.' }, { status: 503 });

    const body = await req.json().catch(() => ({}));
    try {
        if (body?.action === 'toggle' && typeof body.enabled === 'boolean') {
            await setWorkflowEnabled(cfg.token, cfg.repo, GENERATION_WORKFLOW.file, body.enabled);
            console.info(`Problem generation turned ${body.enabled ? 'on' : 'off'} by ${who.userId}`);
            return NextResponse.json({ enabled: body.enabled });
        }
        if (body?.action === 'run') {
            if ((await workflowState(cfg.token, cfg.repo, GENERATION_WORKFLOW.file)) !== 'active') {
                return NextResponse.json({ error: 'Problem generation is turned OFF. Turn it ON first, then run it.' }, { status: 412 });
            }
            const run = await latestRun(cfg.token, cfg.repo, GENERATION_WORKFLOW.file);
            if (run && run.status !== 'completed') {
                return NextResponse.json({ error: 'A run is already in progress.', run }, { status: 409 });
            }
            const res = await github(`/repos/${cfg.repo}/actions/workflows/${GENERATION_WORKFLOW.file}/dispatches`, cfg.token, {
                method: 'POST',
                // Public logs: no names or emails.
                body: JSON.stringify({
                    ref: GENERATION_REF,
                    inputs: { dry_run: body.dryRun ? 'true' : 'false', requested_by: 'generation page (admin)' },
                }),
            });
            if (res.status !== 204) {
                const text = await res.text().catch(() => '');
                console.error('Generation dispatch failed:', res.status, text.slice(0, 300));
                return NextResponse.json({ error: `GitHub refused to start the run (${res.status}). Is the workflow on the main branch yet?` }, { status: 502 });
            }
            return NextResponse.json({ started: true }, { status: 202 });
        }
        return NextResponse.json({ error: 'action must be "toggle" (with enabled) or "run"' }, { status: 400 });
    } catch (e) {
        console.error('Generation change failed:', e);
        return NextResponse.json({ error: apiErrorMessage(e, 'Failed to change problem generation') }, { status: 502 });
    }
}
