"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Users, FileQuestion, BookOpen, Loader2, RefreshCw, ArrowRight, CheckCircle2, AlertTriangle,
    Sparkles, EyeOff, Eye, ShieldCheck, ClipboardCheck, History, Bot,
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
    generation: { ladders: Record<"draft" | "uploaded" | "failed_checks" | "failed_upload", number>; lastRun: { status: string; startedAt: string; dryRun: boolean } | null } | null;
    jobs: Job[];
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
        <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-col gap-1">
                    <h2 className="text-3xl font-bold tracking-tight text-slate-900">Overview</h2>
                    <p className="text-slate-500">Where every problem is, and what needs your attention.</p>
                </div>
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
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        <JobsCard jobs={data.jobs} />
                        <QuickActions />
                    </div>
                    <KeyNumbers data={data} />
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
        {
            n: data.review.pending + data.review.needs_recheck - (data.review.waitingHidden ?? 0),
            label: data.review.waitingHidden === null ? "problems wait for review" : "visible problems are not reviewed yet (existing ladders, not urgent)",
            href: reviewsLink("todo"), tone: "slate",
        },
        { n: data.review.changes_requested, label: "problems have changes requested", href: reviewsLink("changes_requested"), tone: "slate" },
        { n: data.problems.notChecked + data.auto.unverified, label: "problems are not checked yet (next nightly run)", href: reviewsLink("unverified"), tone: "slate" },
        { n: g?.draft ?? 0, label: "generated ladders are test-run drafts (read, then upload or leave)", href: "/admin/generation", tone: "slate" },
        { n: g?.failed_checks ?? 0, label: "generated ladders failed the checks (not uploaded)", href: "/admin/generation", tone: "amber" },
        { n: g?.failed_upload ?? 0, label: "generated ladders failed to upload", href: "/admin/generation", tone: "red" },
        { n: off.length, label: `nightly job${off.length === 1 ? " is" : "s are"} turned OFF: ${off.map((j) => j.name).join(", ")}`, href: "/admin/reviews", tone: "amber" },
        { n: failedRuns.length, label: `last run failed: ${failedRuns.map((j) => j.name).join(", ")}`, href: "/admin/reviews/history", tone: "red" },
    ].filter((i) => i.n > 0);

    return (
        <Card className="shadow-sm border-slate-200">
            <CardHeader className="bg-white rounded-t-xl border-b border-slate-100 pb-4">
                <CardTitle className="text-lg">To do</CardTitle>
                <CardDescription>Things that need a person. Click a line to open the list.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
                {items.length === 0 ? (
                    <div className="flex items-center gap-2 p-5 text-sm text-emerald-700">
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Nothing waits. Every problem is checked and reviewed, and every job ran.
                    </div>
                ) : (
                    <ul className="divide-y divide-slate-100">
                        {items.map((i) => (
                            <li key={i.label}>
                                <Link href={i.href} className="flex items-center gap-3 px-5 py-3 text-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400">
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
            value: g ? g.uploaded : null,
            unit: "ladders uploaded",
            notes: g ? [`${fmt(g.draft)} test-run drafts`, `${fmt(g.failed_checks)} failed checks`, `${fmt(g.failed_upload)} upload failed`] : ["Generation tables not set up"],
            href: "/admin/generation",
        },
        {
            title: "Hidden",
            icon: <EyeOff className="w-4 h-4" aria-hidden="true" />,
            value: data.problems.hidden,
            unit: "problems not shown to students",
            notes: ["New problems stay hidden until approved"],
            href: reviewsLink("todo"),
        },
        {
            title: "Automatic checks",
            icon: <ShieldCheck className="w-4 h-4" aria-hidden="true" />,
            value: data.auto.passed,
            unit: "passed",
            notes: [`${fmt(data.auto.warning)} warning`, `${fmt(data.auto.failed)} failed`, `${fmt(data.auto.unverified + data.problems.notChecked)} not checked`],
            href: reviewsLink("all"),
        },
        {
            title: "Review",
            icon: <ClipboardCheck className="w-4 h-4" aria-hidden="true" />,
            value: data.review.approved,
            unit: "approved",
            notes: [`${fmt(data.review.pending + data.review.needs_recheck)} waiting`, `${fmt(data.review.changes_requested)} changes requested`, `${fmt(data.review.rejected)} rejected`],
            href: reviewsLink("approved"),
        },
        {
            title: "Visible",
            icon: <Eye className="w-4 h-4" aria-hidden="true" />,
            value: data.problems.visible,
            unit: `of ${fmt(data.problems.total)} problems shown to students`,
            notes: ["Includes the ladders kept visible by the transition rule"],
            href: "/admin/problems",
        },
    ];

    return (
        <Card className="shadow-sm border-slate-200">
            <CardHeader className="bg-white rounded-t-xl border-b border-slate-100 pb-4">
                <CardTitle className="text-lg">Problem pipeline</CardTitle>
                <CardDescription>Generation → hidden upload → automatic and AI checks → review → visible to students</CardDescription>
            </CardHeader>
            <CardContent className="p-4 bg-slate-50/50 rounded-b-xl">
                <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    {steps.map((s, i) => (
                        <li key={s.title} className="relative">
                            <Link href={s.href} className="block h-full rounded-lg border border-slate-200 bg-white p-4 hover:border-slate-300 hover:shadow-sm transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400">
                                <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-slate-500">
                                    <span className="text-slate-400 tabular-nums">{i + 1}</span>{s.icon}{s.title}
                                </div>
                                <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">{fmt(s.value)}</div>
                                <div className="text-xs text-slate-500">{s.unit}</div>
                                <ul className="mt-3 space-y-0.5 text-xs text-slate-600">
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
        <Card className="lg:col-span-2 shadow-sm border-slate-200">
            <CardHeader className="bg-white rounded-t-xl border-b border-slate-100 pb-4">
                <div className="flex items-center justify-between">
                    <div>
                        <CardTitle className="text-lg">Automatic jobs</CardTitle>
                        <CardDescription>GitHub Actions. Turn checks on or off on the Reviews page.</CardDescription>
                    </div>
                    <Bot className="w-5 h-5 text-slate-400" aria-hidden="true" />
                </div>
            </CardHeader>
            <CardContent className="p-0">
                <ul className="divide-y divide-slate-100">
                    {jobs.map((j) => {
                        const failed = j.run?.status === "completed" && j.run.conclusion === "failure";
                        return (
                            <li key={j.key} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm">
                                <span className="w-40 font-medium text-slate-800">{j.name}</span>
                                {stateBadge(j.state)}
                                <span className="text-xs text-slate-500">{j.schedule}</span>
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

/* ---------- Quick actions ---------- */

function QuickActions() {
    const actions = [
        { href: "/admin/reviews", icon: <ClipboardCheck className="w-4 h-4 mr-3" aria-hidden="true" />, label: "Review problems" },
        { href: "/admin/reviews/history", icon: <History className="w-4 h-4 mr-3" aria-hidden="true" />, label: "Automatic check history" },
        { href: "/admin/problems", icon: <FileQuestion className="w-4 h-4 mr-3" aria-hidden="true" />, label: "Manage problems" },
        { href: "/admin/users", icon: <Users className="w-4 h-4 mr-3" aria-hidden="true" />, label: "Manage user roles" },
        { href: "/admin/notices", icon: <BookOpen className="w-4 h-4 mr-3" aria-hidden="true" />, label: "Post an announcement" },
    ];
    return (
        <Card className="shadow-sm border-slate-200">
            <CardHeader className="bg-white rounded-t-xl border-b border-slate-100 pb-4">
                <CardTitle className="text-lg">Quick actions</CardTitle>
                <CardDescription>Shortcuts to common tasks</CardDescription>
            </CardHeader>
            <CardContent className="p-4 flex flex-col gap-3 bg-slate-50/50 rounded-b-xl">
                {actions.map((a) => (
                    <Button key={a.href} asChild className="w-full justify-start bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 hover:text-slate-900 hover:border-slate-300 shadow-sm transition-all h-11">
                        <Link href={a.href}>{a.icon}{a.label}</Link>
                    </Button>
                ))}
            </CardContent>
        </Card>
    );
}

/* ---------- Key numbers ---------- */

function KeyNumbers({ data }: { data: Overview }) {
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <MetricCard title="Users" value={fmt(data.users)} note="Registered accounts" icon={<Users className="w-5 h-5 text-slate-700" aria-hidden="true" />} />
            <MetricCard title="Problems" value={fmt(data.problems.total)} note={`${fmt(data.problems.visible)} visible · ${fmt(data.problems.hidden)} hidden`} icon={<FileQuestion className="w-5 h-5 text-slate-700" aria-hidden="true" />} />
            <MetricCard title="Last 7 days" value={fmt(data.week.newProblems)} note={`new problems · ${fmt(data.week.approvals)} approvals`} icon={<ClipboardCheck className="w-5 h-5 text-slate-700" aria-hidden="true" />} />
            <MetricCard title="Published notices" value={fmt(data.notices)} note="Shown to students" icon={<BookOpen className="w-5 h-5 text-emerald-600" aria-hidden="true" />} colorClass="bg-emerald-50" />
        </div>
    );
}

function MetricCard({ title, value, note, icon, colorClass = "bg-slate-50" }: { title: string; value: string; note: string; icon: React.ReactNode; colorClass?: string }) {
    return (
        <Card className="shadow-sm border-slate-100">
            <CardContent className="p-6">
                <div className={`mb-4 inline-flex p-3 rounded-lg ${colorClass}`}>{icon}</div>
                <h3 className="text-sm font-medium text-slate-500 mb-1">{title}</h3>
                <div className="text-3xl font-bold tracking-tight text-slate-900 mb-2 tabular-nums">{value}</div>
                <div className="text-xs font-medium text-slate-500">{note}</div>
            </CardContent>
        </Card>
    );
}

/* ---------- Loading ---------- */

function Skeleton() {
    return (
        <div className="space-y-6" aria-busy="true" aria-label="Loading the overview">
            <div className="flex items-center gap-2 text-sm text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Loading counts…
            </div>
            <div className="h-40 rounded-xl border border-slate-200 bg-slate-50 animate-pulse" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-36 rounded-lg border border-slate-200 bg-slate-50 animate-pulse" />)}
            </div>
        </div>
    );
}
