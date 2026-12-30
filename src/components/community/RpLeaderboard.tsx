"use client";
// Community → Leaderboard (2026-12-30): members ranked by Rating points (RP), this week or all time, overall or
// in one field. Data: /api/leaderboard/rp (src/lib/leaderboard.ts). Level comes from XP and sits beside the name.
import React, { useEffect, useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Loader2, Trophy } from "lucide-react";
import { RankingHelp } from "@/components/RankingHelp";
import type { LeaderBoard, LeaderPeriod, LeaderRow } from "@/lib/leaderboard";

const PERIODS: { key: LeaderPeriod; label: string }[] = [
    { key: "week", label: "This week" },
    { key: "all", label: "All time" },
];

function weekLabel(iso: string): string {
    // Monday 00:00 Korea time, shown as that Korean date
    const d = new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function Row({ r }: { r: LeaderRow }) {
    const medal = r.rank === 1 ? "text-amber-500" : r.rank === 2 ? "text-slate-400" : r.rank === 3 ? "text-orange-400" : "";
    return (
        <tr className={r.me ? "bg-slate-50" : ""}>
            <td className="w-12 py-2.5 pl-4 pr-2 text-sm font-semibold tabular-nums text-slate-700">
                {r.rank <= 3 ? <span className="inline-flex items-center gap-1"><Trophy className={`h-3.5 w-3.5 ${medal}`} aria-hidden />{r.rank}</span> : r.rank}
            </td>
            <td className="py-2.5 pr-3">
                <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar className="h-8 w-8 shrink-0">
                        <AvatarImage src={r.image || undefined} alt="" />
                        <AvatarFallback className="bg-slate-200 text-xs text-slate-600">{r.name.charAt(0).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-medium text-slate-900">{r.name}</span>
                            {r.me && <span className="rounded bg-slate-900 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-white">You</span>}
                        </div>
                        <div className="text-xs text-slate-500">Lv {r.level} · {r.tier}</div>
                    </div>
                </div>
            </td>
            <td className="hidden py-2.5 pr-3 text-right text-sm tabular-nums text-slate-500 sm:table-cell">{r.solved ?? "—"}</td>
            <td className="py-2.5 pr-4 text-right text-sm font-semibold tabular-nums text-slate-900">{r.rp.toLocaleString()}</td>
        </tr>
    );
}

export default function RpLeaderboard() {
    const [period, setPeriod] = useState<LeaderPeriod>("week");
    const [field, setField] = useState<string>("all");
    const [data, setData] = useState<LeaderBoard | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let alive = true;
        setLoading(true);
        setError(null);
        fetch(`/api/leaderboard/rp?period=${period}&field=${field}`)
            .then(async (res) => {
                const body = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(body.error || "Could not load the leaderboard.");
                if (alive) setData(body as LeaderBoard);
            })
            .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : "Could not load the leaderboard."))
            .finally(() => alive && setLoading(false));
        return () => { alive = false; };
    }, [period, field]);

    const fieldName = data?.fields.find((f) => String(f.id) === field)?.name;
    const meOutside = data?.me && !data.rows.some((r) => r.me) ? data.me : null;

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-md border border-slate-300" role="group" aria-label="Period">
                    {PERIODS.map((p) => (
                        <button key={p.key} type="button" onClick={() => setPeriod(p.key)} aria-pressed={period === p.key}
                            className={`whitespace-nowrap border-l border-slate-300 px-3 py-1.5 text-sm first:border-l-0 ${period === p.key ? "bg-slate-900 text-white" : "bg-white text-slate-600 hover:bg-slate-50"}`}>{p.label}</button>
                    ))}
                </div>
                <select aria-label="Field" value={field} onChange={(e) => setField(e.target.value)} className="h-9 rounded-md border border-slate-200 bg-white px-2 text-sm">
                    <option value="all">All fields</option>
                    {(data?.fields ?? []).map((f) => <option key={f.id} value={String(f.id)}>{f.name}</option>)}
                </select>
                <RankingHelp className="ml-auto" />
            </div>
            <p className="text-xs text-slate-500">
                Ranked by Rating points (RP), which you get the first time you solve a problem; harder problems give more.
                {period === "week" && data ? ` This week started ${weekLabel(data.weekStart)}, Monday 00:00 Korea time.` : ""} Updated every few minutes.
            </p>

            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                {loading && !data ? (
                    <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
                ) : error ? (
                    <p className="py-16 text-center text-sm text-slate-500">{error}</p>
                ) : data && data.rows.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 py-16 text-center">
                        <Trophy className="h-8 w-8 text-slate-300" />
                        <p className="font-medium text-slate-900">{period === "week" ? "No one has earned RP this week yet" : "No rankings yet"}{fieldName ? ` in ${fieldName}` : ""}</p>
                        <p className="text-sm text-slate-500">Solve a problem to be the first on the list.</p>
                    </div>
                ) : data ? (
                    <table className={`w-full ${loading ? "opacity-60" : ""}`}>
                        <thead className="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-medium uppercase tracking-wide text-slate-500">
                            <tr>
                                <th scope="col" className="py-2 pl-4 pr-2">#</th>
                                <th scope="col" className="py-2 pr-3">Member</th>
                                <th scope="col" className="hidden py-2 pr-3 text-right sm:table-cell">Solved</th>
                                <th scope="col" className="py-2 pr-4 text-right">RP</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {data.rows.map((r) => <Row key={`${r.rank}-${r.name}-${r.rp}`} r={r} />)}
                            {meOutside && (
                                <>
                                    <tr aria-hidden><td colSpan={4} className="py-1 text-center text-xs text-slate-400">⋯</td></tr>
                                    <Row r={meOutside} />
                                </>
                            )}
                        </tbody>
                    </table>
                ) : null}
            </div>
            {data && !data.me && !loading && !error && (
                <p className="text-xs text-slate-500">You are not on this list yet: solve a problem {period === "week" ? "this week " : ""}to get RP.</p>
            )}
        </div>
    );
}
