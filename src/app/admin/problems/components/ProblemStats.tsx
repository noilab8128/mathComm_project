import React from "react";
import { Card } from "@/components/ui/card";

interface ProblemStatsProps {
    /** Counts over every problem that matches the filters (server), or null while loading */
    stats: { total: number; easy: number; medium: number; hard: number; ladders?: number; singles?: number } | null;
    /** Whether a filter or search narrows the list */
    filtered: boolean;
}

export function ProblemStats({ stats, filtered }: ProblemStatsProps) {
    const scope = filtered ? "Matching the filters" : "All problems";
    const cards = [
        {
            title: "Total Problems", value: stats?.total,
            note: stats?.ladders !== undefined ? `${scope} · ${stats.ladders} ladders, ${stats.singles} single` : scope,
        },
        { title: "Easy (1-3)", value: stats?.easy, note: "Beginner level" },
        { title: "Medium (4-6)", value: stats?.medium, note: "Intermediate level" },
        { title: "Hard (7-10)", value: stats?.hard, note: "Advanced level" },
    ];

    return (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {cards.map((c) => (
                <Card key={c.title} className="p-6 bg-white rounded-lg shadow-sm border border-slate-200">
                    <div className="text-sm text-slate-500 font-medium">{c.title}</div>
                    <div className="text-3xl font-bold text-slate-800 mt-2 tabular-nums">
                        {c.value === undefined ? <span className="inline-block h-8 w-16 rounded bg-slate-100 animate-pulse" aria-label="Loading" /> : c.value.toLocaleString()}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">{c.note}</div>
                </Card>
            ))}
        </div>
    );
}
