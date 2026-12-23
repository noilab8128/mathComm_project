"use client"
// "Continue" panel at the top of Home: the next problem on the left and, for a ladder,
// the whole staircase on the right (Challenge on top, solved steps ticked, the current step marked).
// This is the page's one main button; every other button on Home is secondary.
import React from "react";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DifficultyBadge } from "@/components/DifficultyRating";
import type { ContinueItem, FeedLadder } from "@/lib/homeFeedTypes";
import { FeedDots, timeAgo } from "./FeedLists";

const EYEBROW: Record<ContinueItem["kind"], string> = {
  resume: "Continue where you left off",
  ladder: "Next step on your ladder",
  "first-step": "Start here",
  recommended: "Recommended next",
};
const CTA: Record<ContinueItem["kind"], string> = {
  resume: "Resume",
  ladder: "Next step",
  "first-step": "Start the first step",
  recommended: "Start",
};

/** Plain-text preview of a statement, or null when it contains LaTeX (it would show raw). */
function excerpt(content: string | null | undefined) {
  if (!content || /[$\\]/.test(content)) return null;
  const text = content.replace(/\n*Answer with a single number[^\n]*$/i, "").replace(/\s+/g, " ").trim();
  return text.length > 260 ? text.slice(0, 257).replace(/\s+\S*$/, "") + " …" : text;
}

function LadderStaircase({ ladder, currentId, onOpen }: { ladder: FeedLadder; currentId: string; onOpen: (id: string) => void }) {
  const top = [...ladder.steps].reverse(); // Challenge first
  return (
    <ol className="space-y-0.5" aria-label={`${ladder.name}: ${ladder.solvedCount} of ${ladder.steps.length} solved`}>
      {top.map((s, i) => {
        const current = s.id === currentId;
        const last = i === top.length - 1;
        return (
          <li key={s.id} className="relative flex gap-3">
            <div className="relative flex w-4 flex-shrink-0 justify-center" aria-hidden>
              {!last && <span className="absolute bottom-[-6px] top-[18px] w-px bg-slate-200" />}
              <span
                className={`relative z-10 mt-[7px] flex h-3.5 w-3.5 items-center justify-center rounded-full border ${
                  s.solved ? "border-slate-900 bg-slate-900 text-white" : current ? "border-slate-900 bg-white ring-2 ring-slate-900/15" : "border-slate-300 bg-white"
                }`}
              >
                {s.solved && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                {current && !s.solved && <span className="h-1.5 w-1.5 rounded-full bg-slate-900" />}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpen(s.id)}
              aria-current={current ? "step" : undefined}
              className={`flex min-w-0 flex-1 items-center justify-between gap-3 rounded px-2 py-1 text-left text-[13px] transition-colors hover:bg-slate-50 ${
                current ? "bg-slate-50 font-medium text-slate-900" : s.solved ? "text-slate-500" : "text-slate-700"
              }`}
            >
              <span className="truncate">
                {s.label}
                {s.solved && <span className="sr-only"> (solved)</span>}
              </span>
              <span className="tnum flex-shrink-0 font-mono text-[11px] text-slate-400" title="Level">{s.difficulty}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function ContinuePanel({
  item,
  opening,
  onOpen,
  onBrowse,
}: {
  item: ContinueItem | null;
  /** Problem id being opened, for the button's busy state */
  opening: string | null;
  onOpen: (id: string) => void;
  onBrowse: () => void;
}) {
  if (!item) {
    return (
      <section className="rounded-md border border-slate-200 bg-white p-6 text-sm text-slate-500">
        You have solved everything available right now. New problems are added regularly.
      </section>
    );
  }

  const { ladder, stepLabel, problem } = item;
  const preview = excerpt(problem.content);
  const category = problem.categoryPath?.split(" > ").slice(0, 2).join(" › ");
  const position = ladder ? ladder.steps.findIndex((s) => s.id === problem.id) + 1 : 0;

  return (
    <section aria-label="Continue" className={`grid overflow-hidden rounded-md border border-slate-200 bg-white ${ladder ? "lg:grid-cols-[1fr_280px]" : ""}`}>
      <div className="flex flex-col p-5 sm:p-6">
        <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-slate-500">{EYEBROW[item.kind]}</div>
        <h2 className="mt-2 text-[22px] font-semibold leading-snug tracking-tight text-slate-900">{problem.title}</h2>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <DifficultyBadge difficulty={problem.difficulty} />
          {ladder && stepLabel && position > 0 && (
            <span>
              {stepLabel === "Challenge" ? "Final challenge" : stepLabel} · {position} of {ladder.steps.length} · {ladder.solvedCount} solved
            </span>
          )}
          {category && <span>{category}</span>}
          {item.startedAt && <span>Started {timeAgo(item.startedAt)}</span>}
        </div>
        {item.reasons.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {item.reasons.map((r) => (
              <span key={r} className="rounded border border-slate-200 px-1.5 py-px text-[11px] text-slate-500">{r}</span>
            ))}
          </div>
        )}

        {ladder && (
          <div className="mt-3 flex items-center gap-2 text-xs text-slate-500 lg:hidden">
            <FeedDots ladder={ladder} />
            <span className="truncate">{ladder.name} · {ladder.solvedCount}/{ladder.steps.length}</span>
          </div>
        )}

        {preview && (
          <p className="mt-5 line-clamp-4 border-l-2 border-slate-200 pl-4 font-serif text-[16px] leading-relaxed text-slate-700">{preview}</p>
        )}
        {item.kind === "first-step" && !preview && (
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-600">
            Ladders take you from a warm-up question to a competition-level Challenge in a few short steps.
          </p>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-2 pt-6">
          <Button onClick={() => onOpen(problem.id)} disabled={opening === problem.id} className="h-10 gap-2 px-5">
            {CTA[item.kind]} <ArrowRight className="h-4 w-4" aria-hidden />
          </Button>
          <Button variant="ghost" onClick={onBrowse} className="h-10 px-3 text-slate-600">
            Browse all problems
          </Button>
        </div>
      </div>

      {ladder && (
        <aside className="hidden border-l border-slate-200 bg-slate-50/60 p-5 lg:block">
          <div className="mb-3">
            {/* "Level" sits over the numbers of the steps below (pr-2 = the steps' right padding) */}
            <div className="flex items-baseline justify-between gap-2 text-[11px] font-medium uppercase tracking-[0.08em] text-slate-500">
              <span>
                Ladder <span className="tnum normal-case tracking-normal">· {ladder.solvedCount}/{ladder.steps.length}</span>
              </span>
              <span className="pr-2">Level</span>
            </div>
            <div className="truncate text-sm font-semibold text-slate-900">{ladder.name}</div>
          </div>
          <LadderStaircase ladder={ladder} currentId={problem.id} onOpen={onOpen} />
        </aside>
      )}
    </section>
  );
}
