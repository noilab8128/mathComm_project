import React from "react";
import { Card } from "@/components/ui/card";
import { ChevronDown, ChevronUp } from "lucide-react";

// Folded = one line, so the Ladders view gets more height. Remembered in this browser.
const FOLD_KEY = "admin.problems.statsFolded";

interface ProblemStatsProps {
    /** Counts over every problem that matches the filters (server), or null while loading */
    stats: {
        total: number; easy: number; medium: number; hard: number;
        ladders?: number; singles?: number;
        /** Problems with nothing above them: a ladder's top problem (Challenge) or a single problem */
        main?: number;
        /** Problems linked below a main problem (a ladder's steps) */
        sub?: number;
    } | null;
    /** Whether a filter or search narrows the list */
    filtered: boolean;
}

const Loading = () => <span className="inline-block h-6 w-12 rounded bg-slate-100 animate-pulse" aria-label="Loading" />;

export function ProblemStats({ stats, filtered }: ProblemStatsProps) {
    const scope = filtered ? "Matching the filters" : "All problems";
    const [folded, setFolded] = React.useState(false);
    React.useEffect(() => { setFolded(localStorage.getItem(FOLD_KEY) === "1"); }, []);
    const fold = (v: boolean) => { setFolded(v); localStorage.setItem(FOLD_KEY, v ? "1" : "0"); };
    const n = (v?: number) => (v === undefined ? "…" : v.toLocaleString());

    if (folded) {
        return (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600 shadow-sm">
                <span><span className="font-semibold text-slate-900 tabular-nums">{n(stats?.total)}</span> problems</span>
                {stats?.main !== undefined && <span className="tabular-nums">{n(stats.main)} main · {n(stats.sub)} sub</span>}
                <span className="tabular-nums">Easy {n(stats?.easy)} · Medium {n(stats?.medium)} · Hard {n(stats?.hard)}</span>
                <span className="text-xs text-slate-400">{scope}</span>
                <button type="button" onClick={() => fold(false)} aria-expanded="false"
                    className="ml-auto inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400">
                    Show cards <ChevronDown className="w-3.5 h-3.5" aria-hidden />
                </button>
            </div>
        );
    }
    const levels = [
        { title: "Easy (1-3)", value: stats?.easy, note: "Beginner level" },
        { title: "Medium (4-6)", value: stats?.medium, note: "Intermediate level" },
        { title: "Hard (7-10)", value: stats?.hard, note: "Advanced level" },
    ];
    // Compact cards (about 70px high): the list should start near the top of the screen
    const card = "gap-0 px-4 py-3 bg-white rounded-lg shadow-sm border border-slate-200";

    return (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {/* Total, split into main problems (ladder tops and single problems) and the steps below them */}
            <Card className={`${card} relative`}>
                <button type="button" onClick={() => fold(true)} aria-expanded="true" title="Fold the numbers into one line"
                    className="absolute right-2 top-2 inline-flex items-center gap-0.5 text-[11px] text-slate-400 hover:text-slate-800 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400">
                    Fold <ChevronUp className="w-3 h-3" aria-hidden />
                </button>
                <div className="text-xs text-slate-500 font-medium">Total Problems</div>
                <div className="mt-1 flex items-baseline gap-3">
                    <div className="text-2xl font-bold text-slate-800 tabular-nums">
                        {stats ? stats.total.toLocaleString() : <Loading />}
                    </div>
                    {stats?.main !== undefined && (
                        <div className="text-sm text-slate-600 tabular-nums" title="Main problems: a ladder's top problem (Challenge) or a single problem. Sub problems: a ladder's steps.">
                            <span className="font-semibold text-slate-800">{stats.main.toLocaleString()}</span> main
                            <span className="mx-1 text-slate-300">·</span>
                            <span className="font-semibold text-slate-800">{(stats.sub ?? 0).toLocaleString()}</span> sub
                        </div>
                    )}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                    {stats?.ladders !== undefined ? `${scope} · ${stats.ladders} ladders, ${stats.singles} single` : scope}
                </div>
            </Card>
            {levels.map((c) => (
                <Card key={c.title} className={card}>
                    <div className="text-xs text-slate-500 font-medium">{c.title}</div>
                    <div className="mt-1 flex items-baseline gap-2">
                        <div className="text-2xl font-bold text-slate-800 tabular-nums">
                            {c.value === undefined ? <Loading /> : c.value.toLocaleString()}
                        </div>
                        <div className="text-[11px] text-slate-500">{c.note}</div>
                    </div>
                </Card>
            ))}
        </div>
    );
}
