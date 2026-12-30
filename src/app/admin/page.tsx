"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Loader2, RefreshCw, ArrowRight, CheckCircle2, AlertTriangle, Sparkles, EyeOff, Eye, ShieldCheck, ClipboardCheck,
} from "lucide-react";

// The admin home page: where every problem is in the pipeline, what needs attention today, and whether the
// nightly jobs run. Data: GET /api/admin/overview (counts only).

type Run = { status: string; conclusion: string | null; createdAt: string; url: string; event: string } | null;
interface Job { key: string; name: string; schedule: string; href: string; state: string; run: Run }
interface Overview {
    users: number;
    notices: number;
    problems: { total: number; visible: number | null; hidden: number | null; notChecked: number };
    review: Record<"pending" | "needs_recheck" | "changes_requested" | "rejected" | "approved", number> & { waitingHidden: number | null };
    auto: Record<"passed" | "warning" | "failed" | "unverified", number>;
    week: { newProblems: number; approvals: number };
    students: { active7: number; new30: number; starts7: number; submissions7: number; correct7: number };
    generation: { ladders: Record<"draft" | "uploaded" | "failed_checks" | "failed_upload", number>; lastRun: { status: string; startedAt: string; dryRun: boolean } | null } | null;
    jobs: Job[];
    /** Open Community reports (null until supabase/sql/community_round2.sql is run) */
    communityReports: number | null;
    /** Sharing in the last 30 days (null until supabase/sql/share_events.sql is run) */
    sharing: { shares: number; visits: number; signups: number; topChannel: string | null; top: { title: string; no: number | null; shares: number; visits: number }[] } | null;
}

const fmt = (n: number | null | undefined) => (n === null || n === undefined ? "—" : n.toLocaleString());
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString() : "—");
const reviewsLink = (filter: string) => `/admin/reviews?filter=${filter}`;

export default function AdminOverviewPage() {
    const [data, setData] = useState<Overview | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [loadedAt, setLoadedAt] = useState<Date | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const res = await fetch("/api/admin/overview");
            const json = await res.json();
            if (!res.ok) throw new Error(json.error || "Failed to load the overview");
            setData(json);
            setLoadedAt(new Date());
        } catch (e) {
            setError(e instanceof Error ? e.message : "Failed to load the overview");
        } finally {
            setLoading(false);
        }
    }, []);
    useEffect(() => { load(); }, [load]);

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-slate-500">What needs a person, where every problem is, how students use the site, and the nightly jobs.</p>
                <div className="flex items-center gap-3 text-xs text-slate-500">
                    {loadedAt && <span>Updated {loadedAt.toLocaleTimeString()}</span>}
                    <Button variant="outline" size="sm" onClick={load} disabled={loading}>
                        <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
                        Refresh
                    </Button>
                </div>
            </div>

            {error && (
                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>
            )}

            {!data && loading ? <Skeleton /> : data && (
                <>
                    <TodoCard data={data} />
                    <PipelineCard data={data} />
                    <StudentsCard data={data} />
                    <SharingCard sharing={data.sharing} />
                    <JobsCard jobs={data.jobs} />
                </>
            )}
        </div>
    );
}

/* ---------- To do ---------- */

function TodoCard({ data }: { data: Overview }) {
    const off = data.jobs.filter((j) => j.state.startsWith("disabled"));
    const failedRuns = data.jobs.filter((j) => j.run?.status === "completed" && j.run.conclusion === "failure");
    const g = data.generation?.ladders;
    const items = [
        { n: data.auto.failed, label: "problems failed the automatic check", href: reviewsLink("failed"), tone: "red" },
        { n: data.auto.warning, label: "problems have a warning (automatic or AI check)", href: reviewsLink("warning"), tone: "amber" },
        // New problems stay hidden until approved: these are the ones students are waiting for
        { n: data.review.waitingHidden ?? 0, label: "new problems are hidden and wait for review", href: reviewsLink("hidden"), tone: "amber" },
        // Without the visibility check every waiting problem may be urgent
        ...(data.review.waitingHidden === null
            ? [{ n: data.review.pending + data.review.needs_recheck, label: "problems wait for review", href: reviewsLink("todo"), tone: "slate" }]
            : []),
        { n: data.review.changes_requested, label: "problems have changes requested", href: reviewsLink("changes_requested"), tone: "slate" },
        { n: data.problems.notChecked + data.auto.unverified, label: "problems are not checked yet (next nightly run)", href: reviewsLink("unverified"), tone: "slate" },
        { n: g?.draft ?? 0, label: "generated ladders are test-run drafts (read, then upload or leave)", href: "/admin/generation", tone: "slate" },
        { n: g?.failed_checks ?? 0, label: "generated ladders failed the checks (not uploaded)", href: "/admin/generation", tone: "amber" },
        { n: g?.failed_upload ?? 0, label: "generated ladders failed to upload", href: "/admin/generation", tone: "red" },
        { n: data.communityReports ?? 0, label: "Community reports wait for you", href: "/admin/community", tone: "amber" },
        { n: off.length, label: `nightly job${off.length === 1 ? " is" : "s are"} turned OFF: ${off.map((j) => j.name).join(", ")}`, href: "/admin/reviews", tone: "amber" },
        { n: failedRuns.length, label: `last run failed: ${failedRuns.map((j) => j.name).join(", ")}`, href: "/admin/reviews/history", tone: "red" },
    ].filter((i) => i.n > 0);
    // Problems students already see that nobody has reviewed yet (existing ladders): worth doing, never urgent
    const backlog = data.review.waitingHidden === null ? 0 : data.review.pending + data.review.needs_recheck - data.review.waitingHidden;

    return (
        <Card className="gap-0 py-0 shadow-sm border-slate-200">
            <CardHeader className="px-5 py-3 border-b border-slate-100 gap-0">
                <CardTitle className="text-base">To do</CardTitle>
                <CardDescription className="text-xs">Things that need a person. Click a line to open the list.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
                {items.length === 0 ? (
                    <div className="flex items-center gap-2 px-5 py-3 text-sm text-emerald-700">
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Nothing urgent. New problems are checked and reviewed, and every job ran.
                    </div>
                ) : (
                    <ul className="divide-y divide-slate-100">
                        {items.map((i) => (
                            <li key={i.label}>
                                <Link href={i.href} className="flex items-center gap-3 px-5 py-2.5 text-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400">
                                    <span className={`min-w-10 rounded-md px-2 py-0.5 text-center font-semibold tabular-nums ${i.tone === "red" ? "bg-red-50 text-red-700" : i.tone === "amber" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-700"}`}>
                                        {fmt(i.n)}
                                    </span>
                                    <span className="flex-1 text-slate-700">{i.label}</span>
                                    <ArrowRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
                {backlog > 0 && (
                    <Link href={reviewsLink("todo")} className="flex items-center gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-2 text-xs text-slate-500 hover:text-slate-800 rounded-b-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400">
                        Not urgent: {fmt(backlog)} problems students already see are not reviewed yet (existing ladders).
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Link>
                )}
            </CardContent>
        </Card>
    );
}

/* ---------- Pipeline ---------- */

function PipelineCard({ data }: { data: Overview }) {
    const g = data.generation?.ladders;
    const steps = [
        {
            title: "Generated",
            icon: <Sparkles className="w-4 h-4" aria-hidden="true" />,
            value: g ? g.draft + g.uploaded + g.failed_checks + g.failed_upload : null,
            unit: "ladders generated",
            notes: g ? [`${fmt(g.uploaded)} uploaded · ${fmt(g.draft)} drafts`, `${fmt(g.failed_checks + g.failed_upload)} failed`] : ["Generation tables not set up"],
            href: "/admin/generation",
        },
        {
            title: "Hidden",
            icon: <EyeOff className="w-4 h-4" aria-hidden="true" />,
            value: data.problems.hidden,
            unit: "hidden from students",
            notes: ["New problems stay hidden until approved"],
            href: reviewsLink("todo"),
        },
        {
            title: "Automatic checks",
            icon: <ShieldCheck className="w-4 h-4" aria-hidden="true" />,
            value: data.auto.passed,
            unit: "passed",
            notes: [`${fmt(data.auto.warning)} warning · ${fmt(data.auto.failed)} failed`, `${fmt(data.auto.unverified + data.problems.notChecked)} not checked`],
            href: reviewsLink("all"),
        },
        {
            title: "Review",
            icon: <ClipboardCheck className="w-4 h-4" aria-hidden="true" />,
            value: data.review.approved,
            unit: "approved",
            notes: [`${fmt(data.review.pending + data.review.needs_recheck)} waiting`, `${fmt(data.review.changes_requested)} changes asked · ${fmt(data.review.rejected)} rejected`],
            href: reviewsLink("approved"),
        },
        {
            title: "Visible",
            icon: <Eye className="w-4 h-4" aria-hidden="true" />,
            value: data.problems.visible,
            unit: `of ${fmt(data.problems.total)} shown to students`,
            notes: ["Includes existing ladders kept visible"],
            href: "/admin/problems",
        },
    ];

    return (
        <Card className="gap-0 py-0 shadow-sm border-slate-200">
            <CardHeader className="px-5 py-3 border-b border-slate-100 gap-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                    <CardTitle className="text-base">Problem pipeline</CardTitle>
                    <span className="text-xs text-slate-500">Last 7 days: {fmt(data.week.newProblems)} new problems · {fmt(data.week.approvals)} approvals</span>
                </div>
                <CardDescription className="text-xs">Generation → hidden upload → automatic and AI checks → review → visible to students</CardDescription>
            </CardHeader>
            <CardContent className="p-3 bg-slate-50/50 rounded-b-xl">
                <ol className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                    {steps.map((s, i) => (
                        <li key={s.title} className="relative">
                            <Link href={s.href} className="block h-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 hover:border-slate-300 hover:shadow-sm transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400">
                                <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                                    <span className="text-slate-400 tabular-nums">{i + 1}</span>{s.icon}{s.title}
                                </div>
                                <div className="mt-1 flex items-baseline gap-1.5">
                                    <span className="text-xl font-bold tracking-tight text-slate-900 tabular-nums">{fmt(s.value)}</span>
                                    <span className="text-xs text-slate-500 truncate">{s.unit}</span>
                                </div>
                                <ul className="mt-1 space-y-0.5 text-[11px] text-slate-600">
                                    {s.notes.map((n) => <li key={n}>{n}</li>)}
                                </ul>
                            </Link>
                        </li>
                    ))}
                </ol>
            </CardContent>
        </Card>
    );
}

/* ---------- Jobs ---------- */

function stateBadge(state: string) {
    if (state === "active") return <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-50">ON</Badge>;
    if (state.startsWith("disabled")) return <Badge className="bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-100">OFF</Badge>;
    if (state === "not_available") return <Badge variant="outline" className="text-slate-500">Not on main</Badge>;
    if (state === "not_configured") return <Badge variant="outline" className="text-slate-500">No token</Badge>;
    return <Badge variant="outline" className="text-slate-500">{state}</Badge>;
}

function runText(run: Run) {
    if (!run) return "No runs yet";
    const at = when(run.createdAt);
    if (run.status !== "completed") return `Running (started ${at})`;
    return `${run.conclusion === "success" ? "Succeeded" : run.conclusion === "failure" ? "Failed" : run.conclusion ?? "Done"} · ${at}`;
}

function JobsCard({ jobs }: { jobs: Job[] }) {
    return (
        <Card className="gap-0 py-0 shadow-sm border-slate-200">
            <CardHeader className="px-5 py-3 border-b border-slate-100 gap-0">
                <CardTitle className="text-base">Automatic jobs</CardTitle>
                <CardDescription className="text-xs">GitHub Actions. Turn the checks on or off on the Reviews page.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
                <ul className="divide-y divide-slate-100">
                    {jobs.map((j) => {
                        const failed = j.run?.status === "completed" && j.run.conclusion === "failure";
                        return (
                            <li key={j.key} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2 text-sm">
                                <span className="w-44 shrink-0 whitespace-nowrap font-medium text-slate-800">{j.name}</span>
                                {stateBadge(j.state)}
                                <span className="text-xs text-slate-500 whitespace-nowrap">{j.schedule}</span>
                                <span className={`ml-auto text-xs ${failed ? "text-red-600 font-medium" : "text-slate-600"}`}>
                                    {failed && <AlertTriangle className="inline w-3.5 h-3.5 mr-1 -mt-0.5" aria-hidden="true" />}
                                    {runText(j.run)}
                                </span>
                                <Link href={j.href} className="text-xs text-slate-600 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 rounded">
                                    Open
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            </CardContent>
        </Card>
    );
}

/* ---------- Students ---------- */

function StudentsCard({ data }: { data: Overview }) {
    const st = data.students;
    const rate = st.submissions7 > 0 ? `${Math.round((st.correct7 / st.submissions7) * 100)}%` : "—";
    const cells = [
        { label: "Accounts", value: fmt(data.users), note: `${fmt(st.new30)} started in 30 days`, href: "/admin/users" },
        { label: "Active students", value: fmt(st.active7), note: "solved or submitted", href: "/admin/users" },
        { label: "Problems opened", value: fmt(st.starts7), note: "times a problem was started", href: null },
        { label: "Answers submitted", value: fmt(st.submissions7), note: `${fmt(st.correct7)} correct`, href: null },
        { label: "Correct rate", value: rate, note: "of submitted answers", href: null },
        { label: "Notices", value: fmt(data.notices), note: "published", href: "/admin/notices" },
    ];
    return (
        <Card className="gap-0 py-0 shadow-sm border-slate-200">
            <CardHeader className="px-5 py-3 border-b border-slate-100 gap-0">
                <CardTitle className="text-base">Students</CardTitle>
                <CardDescription className="text-xs">Last 7 days unless noted.</CardDescription>
            </CardHeader>
            <CardContent className="p-3 bg-slate-50/50 rounded-b-xl">
                <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                    {cells.map((c) => {
                        const body = (
                            <>
                                <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{c.label}</div>
                                <div className="text-xl font-bold tracking-tight text-slate-900 tabular-nums">{c.value}</div>
                                <div className="text-[11px] text-slate-500 truncate">{c.note}</div>
                            </>
                        );
                        const box = "block h-full rounded-lg border border-slate-200 bg-white px-3 py-2.5";
                        return (
                            <li key={c.label}>
                                {c.href ? (
                                    <Link href={c.href} className={`${box} hover:border-slate-300 hover:shadow-sm transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400`}>{body}</Link>
                                ) : <div className={box}>{body}</div>}
                            </li>
                        );
                    })}
                </ul>
            </CardContent>
        </Card>
    );
}

/* ---------- Sharing ---------- */

const CHANNEL_NAMES: Record<string, string> = { x: "X", facebook: "Facebook", reddit: "Reddit", whatsapp: "WhatsApp", native: "Phone share", copy: "Copied link", download: "Saved image", other: "Other" };

function SharingCard({ sharing }: { sharing: Overview["sharing"] }) {
    if (!sharing) {
        return (
            <Card className="gap-0 py-0 shadow-sm border-slate-200">
                <CardHeader className="px-5 py-3 gap-0">
                    <CardTitle className="text-base">Sharing</CardTitle>
                    <CardDescription className="text-xs">Not counted yet: run supabase/sql/share_events.sql.</CardDescription>
                </CardHeader>
            </Card>
        );
    }
    const rate = sharing.visits > 0 ? `${Math.round((sharing.signups / sharing.visits) * 100)}%` : "—";
    const cells = [
        { label: "Shares", value: fmt(sharing.shares), note: "Share button used" },
        { label: "Visits from shares", value: fmt(sharing.visits), note: sharing.topChannel ? `most from ${CHANNEL_NAMES[sharing.topChannel] ?? sharing.topChannel}` : "shared links opened" },
        { label: "Sign-ups from shares", value: fmt(sharing.signups), note: "finished onboarding" },
        { label: "Visit → sign-up", value: rate, note: "of visits from shares" },
    ];
    return (
        <Card className="gap-0 py-0 shadow-sm border-slate-200">
            <CardHeader className="px-5 py-3 border-b border-slate-100 gap-0">
                <CardTitle className="text-base">Sharing</CardTitle>
                <CardDescription className="text-xs">Last 30 days. Shared links open the public problem page (/problems/&lt;number&gt;).</CardDescription>
            </CardHeader>
            <CardContent className="p-3 bg-slate-50/50 rounded-b-xl space-y-3">
                <ul className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                    {cells.map((c) => (
                        <li key={c.label} className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
                            <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{c.label}</div>
                            <div className="text-xl font-bold tracking-tight text-slate-900 tabular-nums">{c.value}</div>
                            <div className="text-[11px] text-slate-500 truncate">{c.note}</div>
                        </li>
                    ))}
                </ul>
                {sharing.top.length > 0 && (
                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
                        <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Most shared problems</div>
                        <ol className="mt-1 space-y-1 text-sm">
                            {sharing.top.map((t, i) => (
                                <li key={`${t.no}-${i}`} className="flex items-center justify-between gap-3">
                                    {t.no ? (
                                        <a href={`/problems/${t.no}`} target="_blank" rel="noopener noreferrer" className="truncate text-slate-800 hover:underline">{t.title}</a>
                                    ) : <span className="truncate text-slate-800">{t.title}</span>}
                                    <span className="shrink-0 text-xs text-slate-500 tabular-nums">{fmt(t.shares)} shares · {fmt(t.visits)} visits</span>
                                </li>
                            ))}
                        </ol>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

/* ---------- Loading ---------- */

function Skeleton() {
    return (
        <div className="space-y-4" aria-busy="true" aria-label="Loading the overview">
            <div className="flex items-center gap-2 text-sm text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Loading counts…
            </div>
            <div className="h-24 rounded-xl border border-slate-200 bg-slate-50 animate-pulse" />
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-24 rounded-lg border border-slate-200 bg-slate-50 animate-pulse" />)}
            </div>
        </div>
    );
}
