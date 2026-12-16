"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertTriangle, ExternalLink, FlaskConical, Loader2, Play, RefreshCw } from "lucide-react";
import type { GeneratedLadderRow, GenerationRunRow } from "@/lib/generation";

// Problem generation every two weeks (docs/PROBLEM_GENERATION.md §10). Admins only (middleware + the API).
// The switch turns the scheduled GitHub Actions run on or off, like the automatic checks on /admin/reviews.

interface WorkflowRun { status: string; conclusion: string | null; createdAt: string; url: string }

interface State {
    configured: boolean;
    tablesMissing?: boolean;
    workflow: { name: string; schedule: string; state?: string; enabled?: boolean; run?: WorkflowRun | null; error?: string };
    runs?: GenerationRunRow[];
    ladders?: GeneratedLadderRow[];
    sources?: Record<string, number>;
    cards?: { total: number; auto: number; readyGood: number };
}

const RUN_STYLE: Record<GenerationRunRow["status"], string> = {
    running: "bg-sky-100 text-sky-800",
    ok: "bg-emerald-100 text-emerald-800",
    partial: "bg-amber-100 text-amber-800",
    failed: "bg-red-100 text-red-800",
};

const LADDER_STYLE: Record<GeneratedLadderRow["status"], { label: string; cls: string }> = {
    uploaded: { label: "Uploaded (hidden until approved)", cls: "bg-emerald-100 text-emerald-800" },
    draft: { label: "Draft (test run)", cls: "bg-sky-100 text-sky-800" },
    failed_checks: { label: "Failed checks", cls: "bg-red-100 text-red-800" },
    failed_upload: { label: "Upload failed", cls: "bg-red-100 text-red-800" },
    removed: { label: "Removed", cls: "bg-slate-200 text-slate-700" },
};

const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString() : "—");

export default function GenerationPage() {
    const [state, setState] = useState<State | null>(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState<"toggle" | "run" | "dry" | null>(null);
    const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

    const read = useCallback(async () => {
        setLoading(true);
        const res = await fetch("/api/admin/generation", { cache: "no-store" });
        const data = await res.json().catch(() => ({}));
        if (res.ok) setState(data);
        else setMessage({ text: data.error || `Could not read the state (${res.status})`, error: true });
        setLoading(false);
    }, []);

    useEffect(() => {
        read();
    }, [read]);

    const post = async (kind: "toggle" | "run" | "dry", body: object, done: string) => {
        setBusy(kind);
        setMessage(null);
        const res = await fetch("/api/admin/generation", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        });
        const data = await res.json().catch(() => ({}));
        setMessage(res.ok ? { text: done, error: false } : { text: data.error || `It did not work (${res.status})`, error: true });
        await read();
        setBusy(null);
    };

    const w = state?.workflow;
    const running = w?.run && w.run.status !== "completed";

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Problem generation</h1>
                    <p className="mt-1 max-w-3xl text-sm text-slate-600">
                        On the 1st and 15th of each month: new papers in the Google Drive folder become idea cards, and three unused idea
                        cards become ladders. Ladders that pass every automatic check are uploaded <strong>hidden</strong>; approve them on{" "}
                        <Link href="/admin/reviews" className="underline">Reviews</Link> to show them to students.
                    </p>
                </div>
                <Button variant="outline" size="sm" onClick={read} disabled={loading} className="gap-1.5">
                    <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
                </Button>
            </div>

            {message && (
                <p className={`rounded-md border px-3 py-2 text-sm ${message.error ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>
                    {message.text}
                </p>
            )}

            {/* The switch */}
            <section className="rounded-md border border-slate-200 bg-white">
                {!state ? (
                    <div className="flex items-center gap-2 px-4 py-3 text-sm text-slate-500">
                        <Loader2 className="h-4 w-4 animate-spin" /> Loading…
                    </div>
                ) : !state.configured ? (
                    <p className="px-4 py-3 text-sm text-slate-600">
                        Not connected to GitHub: set <code>GITHUB_DISPATCH_TOKEN</code> on the server to use the switch here.
                    </p>
                ) : (
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-sm">
                        <span className="min-w-48 font-medium text-slate-900">{w?.name}</span>
                        <span className="min-w-44 text-slate-500">{w?.schedule}</span>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={!!w?.enabled}
                            aria-label="Scheduled problem creation"
                            title={w?.enabled ? "Scheduled run is ON. Click to turn it off." : "Scheduled run is OFF. Click to turn it on."}
                            onClick={() => post("toggle", { action: "toggle", enabled: !w?.enabled },
                                w?.enabled ? "Turned off. No new problems will be created." : "Turned on. It runs on the next 1st or 15th at 09:00 KST.")}
                            disabled={busy !== null || w?.state === "unknown"}
                            className="inline-flex items-center gap-2 disabled:opacity-60"
                        >
                            <span className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${w?.enabled ? "bg-emerald-500" : "bg-slate-300"}`}>
                                <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${w?.enabled ? "translate-x-5" : "translate-x-0.5"}`} />
                            </span>
                            <span className={`w-10 text-left font-semibold ${w?.enabled ? "text-emerald-700" : "text-slate-500"}`}>
                                {busy === "toggle" ? <Loader2 className="h-4 w-4 animate-spin" /> : w?.enabled ? "ON" : "OFF"}
                            </span>
                        </button>
                        <span className="text-xs text-slate-500">
                            Last run:{" "}
                            {w?.run ? (
                                <a href={w.run.url} target="_blank" rel="noreferrer" className="underline">
                                    {when(w.run.createdAt)} · {w.run.status === "completed" ? w.run.conclusion : w.run.status}
                                </a>
                            ) : "none"}
                        </span>
                        <div className="ml-auto flex gap-2">
                            <Button size="sm" variant="outline" className="gap-1.5" disabled={busy !== null || !w?.enabled || !!running}
                                title="Write ladders and run the checks, but keep them as drafts (nothing is uploaded)"
                                onClick={() => post("dry", { action: "run", dryRun: true }, "Test run started. It takes about an hour; refresh later.")}>
                                {busy === "dry" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FlaskConical className="h-4 w-4" />} Test run
                            </Button>
                            <Button size="sm" className="gap-1.5" disabled={busy !== null || !w?.enabled || !!running}
                                onClick={() => post("run", { action: "run" }, "Run started. It takes about an hour; refresh later.")}>
                                {busy === "run" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Run now
                            </Button>
                        </div>
                        {w?.state === "disabled_inactivity" && (
                            <span className="w-full text-xs text-amber-700">GitHub turned it off after a long time without activity. Turn it on again.</span>
                        )}
                        {w?.error && <span className="w-full text-xs text-red-700">{w.error}</span>}
                    </div>
                )}
            </section>

            {state?.tablesMissing && (
                <p className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    <AlertTriangle className="h-4 w-4" /> The tables are not there yet: run <code>supabase/sql/problem_generation.sql</code> in the
                    Supabase SQL Editor.
                </p>
            )}

            {/* Counts */}
            {state?.sources && state.cards && (
                <section className="grid gap-3 sm:grid-cols-3">
                    <Stat title="Papers in Drive" lines={[
                        [`${state.sources.new ?? 0}`, "waiting to be read"],
                        [`${state.sources.done ?? 0}`, "read"],
                        [`${(state.sources.skipped ?? 0) + (state.sources.duplicate ?? 0)}`, "skipped or duplicate"],
                        [`${state.sources.failed ?? 0}`, "failed (tried again, up to 3 times)"],
                    ]} />
                    <Stat title="Idea cards" lines={[
                        [`${state.cards.total}`, "in total"],
                        [`${state.cards.auto}`, "made automatically"],
                        [`${state.cards.readyGood}`, "unused with a good ladder fit"],
                    ]} />
                    <Stat title="Generated ladders (last 40)" lines={[
                        [`${state.ladders?.filter((l) => l.status === "uploaded").length ?? 0}`, "uploaded"],
                        [`${state.ladders?.filter((l) => l.status === "draft").length ?? 0}`, "drafts"],
                        [`${state.ladders?.filter((l) => l.status.startsWith("failed")).length ?? 0}`, "failed"],
                    ]} />
                </section>
            )}

            {/* Runs */}
            {state?.runs && (
                <section>
                    <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Recent runs</h2>
                    <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Started</TableHead>
                                    <TableHead>Result</TableHead>
                                    <TableHead className="text-right">New papers</TableHead>
                                    <TableHead className="text-right">Papers read</TableHead>
                                    <TableHead className="text-right">Cards</TableHead>
                                    <TableHead className="text-right">Ladders</TableHead>
                                    <TableHead className="text-right">Cost</TableHead>
                                    <TableHead>Note</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {state.runs.length === 0 && (
                                    <TableRow><TableCell colSpan={8} className="text-sm text-slate-500">No runs yet.</TableCell></TableRow>
                                )}
                                {state.runs.map((r) => (
                                    <TableRow key={r.id}>
                                        <TableCell className="whitespace-nowrap text-sm">
                                            {r.github_run_url ? (
                                                <a href={r.github_run_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">
                                                    {when(r.started_at)} <ExternalLink className="h-3 w-3" />
                                                </a>
                                            ) : when(r.started_at)}
                                            {r.dry_run && <span className="ml-1 text-xs text-sky-700">test</span>}
                                        </TableCell>
                                        <TableCell><Badge className={RUN_STYLE[r.status]}>{r.status}</Badge></TableCell>
                                        <TableCell className="text-right tabular-nums">{r.files_new}</TableCell>
                                        <TableCell className="text-right tabular-nums">{r.files_processed}</TableCell>
                                        <TableCell className="text-right tabular-nums">{r.cards_added}</TableCell>
                                        <TableCell className="text-right tabular-nums">
                                            {r.ladders_made}{r.ladders_failed ? <span className="text-red-700"> / {r.ladders_failed} failed</span> : ""}
                                        </TableCell>
                                        <TableCell className="text-right tabular-nums">${Number(r.cost_usd).toFixed(2)}</TableCell>
                                        <TableCell className="max-w-xs truncate text-xs text-slate-600" title={r.note ?? ""}>{r.note ?? ""}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </section>
            )}

            {/* Ladders */}
            {state?.ladders && (
                <section>
                    <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Generated ladders</h2>
                    {state.ladders.some((l) => l.status === "draft") && (
                        <p className="mb-2 text-xs text-slate-600">
                            A draft (test run) is not uploaded. After reading it, upload it from <code>olympiad/</code> with{" "}
                            <code>python3 generate/make_ladders.py --upload-draft &lt;Key&gt;</code> (the checks run again first).
                        </p>
                    )}
                    <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Key</TableHead>
                                    <TableHead>Name</TableHead>
                                    <TableHead>Idea card</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Checks</TableHead>
                                    <TableHead>Review</TableHead>
                                    <TableHead className="text-right">Cost</TableHead>
                                    <TableHead>Made</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {state.ladders.length === 0 && (
                                    <TableRow><TableCell colSpan={8} className="text-sm text-slate-500">No ladders yet.</TableCell></TableRow>
                                )}
                                {state.ladders.map((l) => {
                                    const errors = l.errors ?? [];
                                    const warnings = l.warnings ?? [];
                                    return (
                                        <TableRow key={l.id}>
                                            <TableCell className="font-mono text-xs">{l.ladder_key}</TableCell>
                                            <TableCell className="text-sm">
                                                {l.root_problem_id ? (
                                                    <Link href={`/admin/reviews/${l.root_problem_id}`} className="underline">{l.name ?? "(no name)"}</Link>
                                                ) : (l.name ?? "—")}
                                            </TableCell>
                                            <TableCell className="font-mono text-xs text-slate-600">{l.source_ref ?? "—"}</TableCell>
                                            <TableCell><Badge className={LADDER_STYLE[l.status].cls}>{LADDER_STYLE[l.status].label}</Badge></TableCell>
                                            <TableCell className="max-w-sm text-xs text-slate-600">
                                                {errors.length > 0 ? (
                                                    <span className="text-red-700" title={errors.join("\n")}>{errors.length} problem(s): {errors[0]}</span>
                                                ) : warnings.length > 0 ? (
                                                    <span className="text-amber-700" title={warnings.join("\n")}>{warnings.length} warning(s) to read</span>
                                                ) : "All passed"}
                                            </TableCell>
                                            <TableCell className="whitespace-nowrap text-xs">
                                                <ReviewProgress ladder={l} />
                                            </TableCell>
                                            <TableCell className="text-right tabular-nums">${Number(l.cost_usd).toFixed(2)}</TableCell>
                                            <TableCell className="whitespace-nowrap text-xs text-slate-500">{when(l.created_at)}</TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </div>
                </section>
            )}
        </div>
    );
}

/** Uploaded ladders: approved / total, plus what still waits, with a link to review the ladder from its first problem. */
function ReviewProgress({ ladder }: { ladder: GeneratedLadderRow }) {
    const r = ladder.review;
    if (ladder.status !== "uploaded" || !r) return <span className="text-slate-400">—</span>;
    if (r.problems === 0) return <span className="text-slate-500">Problems not found</span>;
    const done = r.approved === r.problems;
    return (
        <div className="space-y-0.5">
            <div className={done ? "font-medium text-emerald-700" : "text-slate-700"}>
                <span className="tabular-nums">{r.approved}/{r.problems}</span> approved
                {r.visible > 0 && <span className="text-slate-500"> · {r.visible} visible</span>}
            </div>
            {!done && (
                <div className="text-slate-500">
                    {r.waiting > 0 && <span>{r.waiting} waiting</span>}
                    {r.flagged > 0 && <span className="text-amber-700">{r.waiting > 0 ? " · " : ""}{r.flagged} flagged</span>}
                    {ladder.root_problem_id && (
                        <Link href={`/admin/reviews/${ladder.root_problem_id}`} className="ml-2 underline">Review</Link>
                    )}
                </div>
            )}
        </div>
    );
}

function Stat({ title, lines }: { title: string; lines: [string, string][] }) {
    return (
        <div className="rounded-md border border-slate-200 bg-white px-4 py-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</div>
            <ul className="mt-2 space-y-0.5 text-sm text-slate-700">
                {lines.map(([n, label]) => (
                    <li key={label}><span className="tabular-nums font-semibold text-slate-900">{n}</span> {label}</li>
                ))}
            </ul>
        </div>
    );
}
