"use client";
// Admin → Community (2026-12-20): reports grouped by the post or comment they are about, hidden writing,
// and photos no post uses. Actions: hide, show again, dismiss the reports, delete. Admins only.

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, RefreshCw, ExternalLink, ShieldAlert, Eye, Trash2, Check, ImageOff } from "lucide-react";
import { reportReasonLabel, timeAgo } from "@/lib/communityShared";

type Item = {
    key: string;
    kind: "post" | "comment";
    postId: string;
    commentId: string | null;
    postTitle: string;
    text: string;
    authorName: string;
    createdAt: string | null;
    hidden: boolean;
    hiddenReason: string | null;
    deleted: boolean;
    openReports: number;
    reports: { id: string; reason: string; details: string | null; reporter: string; status: string; createdAt: string }[];
    lastReportAt: string | null;
};
type Summary = { openReports: number; hiddenPosts: number; hiddenComments: number; posts7: number; comments7: number; unusedPhotos: number | null };

const VIEWS = [
    { key: "open", label: "Open reports" },
    { key: "hidden", label: "Hidden now" },
    { key: "closed", label: "Closed reports" },
] as const;
type View = (typeof VIEWS)[number]["key"];

// useSearchParams needs a Suspense boundary for the build
export default function AdminCommunityPage() {
    return (
        <Suspense fallback={<div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>}>
            <CommunityModeration />
        </Suspense>
    );
}

function CommunityModeration() {
    const router = useRouter();
    const params = useSearchParams();
    const view = (VIEWS.some((v) => v.key === params.get("view")) ? params.get("view") : "open") as View;
    const [summary, setSummary] = useState<Summary | null>(null);
    const [items, setItems] = useState<Item[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [cleanup, setCleanup] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch(`/api/admin/community?view=${view}`);
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "Could not load.");
            setSummary(data.summary);
            setItems(data.items || []);
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : "Could not load.");
        } finally {
            setLoading(false);
        }
    }, [view]);
    useEffect(() => { load(); }, [load]);

    const act = async (item: Item, action: "hide" | "unhide" | "dismiss" | "delete") => {
        const what = item.kind === "post" ? "post" : "comment";
        const ask = {
            hide: `Hide this ${what}? Its author is told; its open reports are closed.`,
            unhide: `Show this ${what} to everyone again? Its open reports are dismissed.`,
            dismiss: `Close the reports without action?${item.hiddenReason === "reports" ? ` The ${what} is shown again.` : ""}`,
            delete: `Delete this ${what}? This cannot be undone.`,
        }[action];
        if (!confirm(ask)) return;
        setBusy(item.key);
        try {
            const res = await fetch("/api/admin/community", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action, postId: item.postId, commentId: item.commentId }),
            });
            if (!res.ok) alert((await res.json().catch(() => ({}))).error || "The action failed.");
            await load();
        } finally {
            setBusy(null);
        }
    };

    const runCleanup = async () => {
        if (!confirm("Delete photos that were uploaded more than a day ago but are in no post?")) return;
        setCleanup("Cleaning up…");
        const res = await fetch("/api/admin/community/cleanup", { method: "POST" });
        const data = await res.json().catch(() => ({}));
        setCleanup(res.ok ? `Removed ${data.removed} photo${data.removed === 1 ? "" : "s"}.` : data.error || "Clean-up failed.");
        await load();
    };

    const link = (i: Item) => `/dashboard/community/${i.postId}${i.commentId ? `#comment-${i.commentId}` : ""}`;

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-slate-500">
                    Reports from students, writing that is hidden now, and unused photos. Reports from 3 people hide a post or comment until you decide.
                </p>
                <Button variant="outline" size="sm" onClick={load} className="bg-white">
                    <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} /> Refresh
                </Button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                    { label: "Open reports", value: summary?.openReports, note: "waiting for you" },
                    { label: "Hidden now", value: summary ? summary.hiddenPosts + summary.hiddenComments : undefined, note: summary ? `${summary.hiddenPosts} posts · ${summary.hiddenComments} comments` : "" },
                    { label: "New in 7 days", value: summary?.posts7, note: summary ? `posts · ${summary.comments7} comments` : "" },
                    { label: "Unused photos", value: summary?.unusedPhotos ?? "—", note: "older than a day, in no post" },
                ].map((c) => (
                    <div key={c.label} className="bg-white rounded-lg border border-slate-200 shadow-sm px-4 py-3">
                        <div className="text-xs text-slate-500">{c.label}</div>
                        <div className="flex items-baseline gap-2">
                            <span className="text-2xl font-bold text-slate-900 tabular-nums">{summary ? c.value : "–"}</span>
                            <span className="text-xs text-slate-500 truncate">{c.note}</span>
                        </div>
                    </div>
                ))}
            </div>

            {summary && (summary.unusedPhotos ?? 0) > 0 && (
                <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm">
                    <ImageOff className="h-4 w-4 text-slate-400" />
                    <span className="text-slate-700">{summary.unusedPhotos} photo{summary.unusedPhotos === 1 ? " was" : "s were"} uploaded but never used in a post.</span>
                    <Button size="sm" variant="outline" onClick={runCleanup}>Delete them</Button>
                    {cleanup && <span className="text-slate-500">{cleanup}</span>}
                </div>
            )}

            <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-3 border-b border-slate-200 flex flex-wrap items-center gap-2 bg-slate-50/50">
                    <div className="flex rounded-md border border-slate-200 bg-white p-0.5" role="group" aria-label="View">
                        {VIEWS.map((v) => (
                            <button key={v.key} type="button" aria-pressed={view === v.key} onClick={() => router.replace(`/admin/community?view=${v.key}`)}
                                className={`rounded px-2.5 py-1 text-xs ${view === v.key ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"}`}>
                                {v.label}
                            </button>
                        ))}
                    </div>
                </div>

                {loading && !items.length ? (
                    <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
                ) : error ? (
                    <p className="py-16 text-center text-sm text-red-600">{error}</p>
                ) : items.length === 0 ? (
                    <p className="py-16 text-center text-sm text-slate-500">
                        {view === "open" ? "No open reports. Nothing to do." : view === "hidden" ? "Nothing is hidden." : "No closed reports yet."}
                    </p>
                ) : (
                    <ul className="divide-y divide-slate-100">
                        {items.map((i) => (
                            <li key={i.key} className="p-4">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="min-w-0 flex-1">
                                        <div className="mb-1 flex flex-wrap items-center gap-1.5 text-xs">
                                            <Badge variant="secondary" className="font-normal">{i.kind === "post" ? "Post" : "Comment"}</Badge>
                                            {i.hidden && (
                                                <Badge variant="outline" className="gap-1 border-amber-300 font-normal text-amber-700">
                                                    <ShieldAlert className="h-3 w-3" />{i.hiddenReason === "reports" ? "Hidden by reports" : "Hidden by a moderator"}
                                                </Badge>
                                            )}
                                            {i.deleted && <Badge variant="outline" className="font-normal text-slate-500">Deleted</Badge>}
                                            {i.openReports > 0 && <Badge className="bg-red-600 font-normal hover:bg-red-600">{i.openReports} open report{i.openReports === 1 ? "" : "s"}</Badge>}
                                            <span className="text-slate-500">by {i.authorName}{i.createdAt ? ` · ${timeAgo(i.createdAt)}` : ""}</span>
                                        </div>
                                        <div className="truncate text-sm font-medium text-slate-900">
                                            {i.kind === "comment" ? <span className="text-slate-500">On “{i.postTitle}”</span> : i.postTitle}
                                        </div>
                                        {i.text && <p className="mt-0.5 line-clamp-2 text-sm text-slate-600">{i.text}</p>}
                                        {i.reports.length > 0 && (
                                            <ul className="mt-2 space-y-1 text-xs text-slate-600">
                                                {i.reports.slice(0, 5).map((r) => (
                                                    <li key={r.id} className="flex flex-wrap gap-x-2">
                                                        <span className="font-medium text-slate-800">{reportReasonLabel(r.reason)}</span>
                                                        <span className="text-slate-500">{r.reporter} · {timeAgo(r.createdAt)}{r.status !== "open" ? ` · ${r.status}` : ""}</span>
                                                        {r.details && <span className="w-full text-slate-600">“{r.details}”</span>}
                                                    </li>
                                                ))}
                                                {i.reports.length > 5 && <li className="text-slate-500">and {i.reports.length - 5} more</li>}
                                            </ul>
                                        )}
                                    </div>
                                    <div className="flex shrink-0 flex-wrap items-center gap-1">
                                        <Button asChild variant="ghost" size="sm"><Link href={link(i)} target="_blank"><ExternalLink className="mr-1 h-4 w-4" />Open</Link></Button>
                                        {!i.deleted && (
                                            <>
                                                {i.hidden ? (
                                                    <Button variant="outline" size="sm" disabled={busy === i.key} onClick={() => act(i, "unhide")}><Eye className="mr-1 h-4 w-4" />Show again</Button>
                                                ) : (
                                                    <Button variant="outline" size="sm" disabled={busy === i.key} onClick={() => act(i, "hide")}><ShieldAlert className="mr-1 h-4 w-4" />Hide</Button>
                                                )}
                                                {i.openReports > 0 && (
                                                    <Button variant="outline" size="sm" disabled={busy === i.key} onClick={() => act(i, "dismiss")}><Check className="mr-1 h-4 w-4" />Dismiss</Button>
                                                )}
                                                <Button variant="ghost" size="sm" disabled={busy === i.key} onClick={() => act(i, "delete")} className="text-red-500 hover:bg-red-50 hover:text-red-600">
                                                    <Trash2 className="mr-1 h-4 w-4" />Delete
                                                </Button>
                                            </>
                                        )}
                                    </div>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}
