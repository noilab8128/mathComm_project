"use client"
// Key numbers: solved, rating, streak, level.
//  - SidebarStats: a 2x2 block in the left sidebar (SideNav), from 1024px wide
//  - StatStrip variant="row": a 1x4 row with sub-lines
//  - StatStrip variant="compact": one short line of four numbers, on the Home page where the sidebar is hidden
import React, { useCallback, useEffect, useState } from "react";
import { sharedJson } from "@/lib/sharedFetch";
import Link from "next/link";
import type { UserStats } from "./useHomeData";
import { RankingHelp } from "@/components/RankingHelp";

/** Fire this after the user may have solved something, so the sidebar numbers reload. */
export const STATS_CHANGED_EVENT = "mq-stats-changed";

const EMPTY: UserStats = {
  current_level: 1, total_xp: 0, ranking_points: 0, tier: "Bronze III",
  current_streak: 0, longest_streak: 0, problems_solved: 0, problems_attempted: 0,
};

type Variant = "row" | "column" | "compact";

function Cell({ label, children, sub, variant }: { label: React.ReactNode; children: React.ReactNode; sub?: React.ReactNode; variant: Variant }) {
  if (variant === "compact") {
    return (
      <div className="min-w-0 px-2 py-2 text-center">
        <div className="tnum text-base font-semibold leading-tight tracking-tight text-slate-900">{children}</div>
        <div className="truncate text-[10px] font-medium uppercase tracking-[0.06em] text-slate-500">{label}</div>
      </div>
    );
  }
  if (variant === "column") {
    return (
      <div className="min-w-0 px-3 py-2">
        <div className="text-[10px] font-medium uppercase tracking-[0.08em] text-slate-500">{label}</div>
        <div className="tnum text-lg font-semibold leading-snug tracking-tight text-slate-900">{children}</div>
        {sub && <div className="truncate text-[11px] text-slate-500">{sub}</div>}
      </div>
    );
  }
  return (
    <div className="min-w-0 px-5 py-4">
      <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-slate-500">{label}</div>
      <div className="tnum mt-1 text-2xl font-semibold tracking-tight text-slate-900">{children}</div>
      {sub && <div className="mt-0.5 truncate text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

export function StatStrip({ stats, solvedCount, variant = "row" }: { stats?: UserStats; solvedCount: number; variant?: Variant }) {
  const s = stats ?? EMPTY;
  // Level L starts at (L-1)^2 * 100 XP (see lib/progression.ts)
  const levelStart = Math.pow(s.current_level - 1, 2) * 100;
  const levelEnd = Math.pow(s.current_level, 2) * 100;
  const pct = Math.min(100, Math.max(0, ((s.total_xp - levelStart) / (levelEnd - levelStart)) * 100));
  const column = variant === "column";

  if (variant === "compact") {
    return (
      <Link href="/dashboard/stats" aria-label="Your progress (open Statistics)" className="grid grid-cols-4 divide-x divide-slate-200 rounded-md border border-slate-200 bg-white hover:bg-slate-50">
        <Cell variant="compact" label="Solved">{solvedCount}</Cell>
        <Cell variant="compact" label="Rating">{s.ranking_points}</Cell>
        <Cell variant="compact" label="Streak">{s.current_streak}</Cell>
        <Cell variant="compact" label={`Level · ${Math.round(pct)}%`}>{s.current_level}</Cell>
      </Link>
    );
  }

  const toNext = Math.max(0, levelEnd - s.total_xp);
  const level = column ? (
    <div className="min-w-0 px-3 py-2" title={`${toNext} XP to level ${s.current_level + 1}`}>
      <div className="text-[10px] font-medium uppercase tracking-[0.08em] text-slate-500">Level</div>
      <div className="tnum text-lg font-semibold leading-snug tracking-tight text-slate-900">{s.current_level}</div>
      <div className="mt-1 h-1 bg-slate-100" aria-hidden>
        <div className="h-1 bg-slate-900" style={{ width: `${pct}%` }} />
      </div>
      <div className="tnum mt-0.5 truncate text-[11px] text-slate-500">{toNext} XP to next</div>
    </div>
  ) : (
    <div className="min-w-0 px-5 py-4">
      <div className="flex items-baseline justify-between gap-2">
        <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-slate-500">Level</div>
        <Link href="/dashboard/stats" className="text-[11px] text-slate-500 hover:text-slate-900">Statistics →</Link>
      </div>
      <div className="tnum mt-1 text-2xl font-semibold tracking-tight text-slate-900">{s.current_level}</div>
      <div className="mt-1.5 h-1 bg-slate-100" aria-hidden>
        <div className="h-1 bg-slate-900" style={{ width: `${pct}%` }} />
      </div>
      <div className="tnum mt-1 truncate text-xs text-slate-500">
        {toNext} XP to level {s.current_level + 1}
      </div>
    </div>
  );

  return (
    <section
      aria-label="Your progress"
      className={
        column
          ? "grid grid-cols-2 rounded-md border border-slate-200 bg-white [&>*:nth-child(-n+2)]:border-b [&>*:nth-child(odd)]:border-r [&>*]:border-slate-200"
          : "grid grid-cols-2 divide-slate-200 rounded-md border border-slate-200 bg-white md:grid-cols-4 md:divide-x [&>*:nth-child(-n+2)]:border-b [&>*:nth-child(-n+2)]:border-slate-200 md:[&>*:nth-child(-n+2)]:border-b-0"
      }
    >
      <Cell variant={variant} label="Solved" sub={s.problems_attempted > 0 ? `${s.problems_attempted} attempted` : "problems"}>
        {solvedCount}
      </Cell>
      {/* "?" opens the explanation of XP, levels, rating and tiers (not in the compact strip, which is one big link) */}
      <Cell variant={variant} label={<span className="inline-flex items-center gap-1">Rating <RankingHelp variant="icon" /></span>} sub={s.tier}>
        {s.ranking_points}
      </Cell>
      <Cell variant={variant} label="Streak" sub={s.longest_streak > 0 ? `best ${s.longest_streak}${column ? "" : " days"}` : "days in a row"}>
        {s.current_streak}
      </Cell>
      {level}
    </section>
  );
}

/** The stats column for the left sidebar. Loads its own numbers, so it works on every page with the sidebar. */
export function SidebarStats({ variant = "column" }: { variant?: "column" | "compact" }) {
  const [stats, setStats] = useState<UserStats | undefined>();
  const [solvedCount, setSolvedCount] = useState<number | null>(null);

  // The first load shares its requests with the home page (src/lib/sharedFetch.ts); later reloads (stats changed) are fresh
  const load = useCallback(async (fresh = true) => {
    try {
      const [profile, progress] = await Promise.all([
        sharedJson<any>("/api/user/profile", { fresh }), // eslint-disable-line @typescript-eslint/no-explicit-any
        sharedJson<any>("/api/user/progress", { fresh }), // eslint-disable-line @typescript-eslint/no-explicit-any
      ]);
      const userStats: UserStats | undefined = profile?.user_stats ?? undefined;
      setStats(userStats);
      // Same rule as the dashboard (useHomeData): the larger of the two counts
      setSolvedCount(Math.max(progress?.solvedIds?.length || 0, userStats?.problems_solved || 0));
    } catch (err) {
      console.error("Failed to load sidebar stats:", err);
    }
  }, []);

  useEffect(() => {
    load(false);
    const reload = () => load(true);
    window.addEventListener(STATS_CHANGED_EVENT, reload);
    return () => window.removeEventListener(STATS_CHANGED_EVENT, reload);
  }, [load]);

  if (solvedCount === null) return variant === "compact" ? <div className="h-[52px] rounded-md border border-slate-200 bg-white" aria-hidden /> : null;
  if (variant === "compact") return <StatStrip variant="compact" stats={stats} solvedCount={solvedCount} />;
  return (
    <div>
      <StatStrip variant="column" stats={stats} solvedCount={solvedCount} />
      <Link href="/dashboard/stats" className="mt-1.5 inline-block px-1 text-[11px] text-slate-500 hover:text-slate-900">
        Statistics →
      </Link>
    </div>
  );
}
