"use client"
// "How points work": a button that opens a short explanation of XP, Level, Rating (RP), tiers and streaks.
// Every number comes from src/lib/progression.ts (the rules used when an answer is saved) and src/lib/submissions.ts
// (points only for the first correct answer), so this text stays right if those numbers change.
import React from "react";
import { HelpCircle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { COMMUNITY_TRUST_XP, RP_WRONG_FLOOR_PCT, RP_WRONG_FREE, RP_WRONG_STEP_PCT, TIERS, WEEKLY_XP_GOAL, calculateRewards } from "@/lib/progression";

const EXAMPLE_LEVELS = [2, 4, 6, 8];
const LEVEL_ROWS = [2, 3, 5, 10, 20];
/** XP at which a level starts: the inverse of calculateLevel (Level = floor(sqrt(XP / 100)) + 1) */
const levelStartXp = (level: number) => (level - 1) ** 2 * 100;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {children}
    </section>
  );
}

export function RankingHelp({ variant = "link", className = "" }: { variant?: "link" | "icon"; className?: string }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        {variant === "icon" ? (
          <button
            type="button"
            aria-label="How points work"
            title="How points work"
            className={`-m-[5px] inline-flex rounded p-[5px] text-slate-400 hover:text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-400 ${className}`}
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            type="button"
            className={`inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-400 ${className}`}
          >
            <HelpCircle className="h-3.5 w-3.5" /> How points work
          </button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>How points work</DialogTitle>
          <DialogDescription>
            You get two scores from solving problems: <strong>XP</strong> raises your <strong>Level</strong>, and{" "}
            <strong>Rating</strong> points (RP) decide your <strong>tier</strong>.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 text-sm text-slate-600">
          <Section title="Earning points">
            <p>
              You get points the <strong>first time</strong> you answer a problem correctly. Harder problems (higher
              level) give more. Wrong answers and solving a problem again are saved, but give no points.
            </p>
            <table className="w-full text-left text-xs">
              <thead className="text-slate-500">
                <tr><th className="py-1 font-medium">Problem level</th>{EXAMPLE_LEVELS.map((l) => <th key={l} className="py-1 text-right font-medium">{l}</th>)}</tr>
              </thead>
              <tbody className="tnum text-slate-800">
                <tr className="border-t border-slate-100">
                  <td className="py-1">XP</td>
                  {EXAMPLE_LEVELS.map((l) => <td key={l} className="py-1 text-right">{calculateRewards(l, true).xpEarned}</td>)}
                </tr>
                <tr className="border-t border-slate-100">
                  <td className="py-1">Rating (RP)</td>
                  {EXAMPLE_LEVELS.map((l) => <td key={l} className="py-1 text-right">{calculateRewards(l, true).rpEarned}</td>)}
                </tr>
                <tr className="border-t border-slate-100">
                  <td className="py-1">RP for the first 3 solvers</td>
                  {EXAMPLE_LEVELS.map((l) => <td key={l} className="py-1 text-right">{calculateRewards(l, true, true).rpEarned}</td>)}
                </tr>
              </tbody>
            </table>
            <p className="text-xs text-slate-500">
              The problem level is the number shown next to each problem (for example, the numbers beside the steps of a
              ladder). The first three students to solve a problem get 50% more Rating.
            </p>
            <p className="text-xs text-slate-500">
              Guessing costs Rating: up to {RP_WRONG_FREE} wrong answers to a problem are free, then each further wrong
              answer takes {RP_WRONG_STEP_PCT}% off the Rating you get when you solve it (never below{" "}
              {RP_WRONG_FLOOR_PCT}%). XP is not reduced.
            </p>
          </Section>

          <Section title="Level (from XP)">
            <p>Each level needs more XP than the one before.</p>
            <div className="tnum flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-800">
              {LEVEL_ROWS.map((l) => (
                <span key={l}>Level {l}: {levelStartXp(l).toLocaleString()} XP</span>
              ))}
            </div>
          </Section>

          <Section title="Rating tiers (from RP)">
            <div className="tnum grid grid-cols-2 gap-x-6 gap-y-0.5 text-xs text-slate-800 sm:grid-cols-3">
              {TIERS.map((t) => (
                <div key={t.name} className="flex justify-between gap-2">
                  <span>{t.name}</span>
                  <span className="text-slate-500">{t.minRP.toLocaleString()}</span>
                </div>
              ))}
            </div>
            <p className="text-xs text-slate-500">
              Your Rating also counts in the field of each problem (Algebra, Number Theory, …), so you have a tier in every
              field too. These are the field ratings on the Statistics page.
            </p>
          </Section>

          <Section title="Leaderboard, weekly goal and streak">
            <p>
              The <strong>Leaderboard</strong> in Community ranks students by Rating (RP), this week (from Monday
              00:00 Korean time) or all time, overall or in one field. Your Level is shown next to your name.
            </p>
            <p className="mt-2">
              XP is for your own progress: your Level, and Home&apos;s weekly goal of {WEEKLY_XP_GOAL} XP. With{" "}
              {COMMUNITY_TRUST_XP} XP you can also add photos and web addresses in Community. XP and RP are never spent.
            </p>
            <p className="mt-2">
              Your <strong>streak</strong> is the number of days in a row on which you answered at least one problem
              (days in Korean time). It does not give points.
            </p>
          </Section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
