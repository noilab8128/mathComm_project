"use client"
// Home lists built from GET /api/home: recommended ladders, my queue, ladders in progress, problems to try again.
// Buttons here are secondary (outline); the Continue panel holds the page's one main button.
import React from "react";
import { ListChecks, ListPlus, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FeedLadder, FeedPick, MyLadder, RetryItem } from "@/lib/homeFeedTypes";

export function timeAgo(iso: string) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  return `${Math.floor(days / 30)} month${days >= 60 ? "s" : ""} ago`;
}

/** One segment per step: solved = dark, next = outlined, the Challenge segment is wider. */
export function FeedDots({ ladder }: { ladder: FeedLadder }) {
  return (
    <div className="flex items-center gap-[3px]" role="img" aria-label={`${ladder.solvedCount} of ${ladder.steps.length} steps solved`}>
      {ladder.steps.map((s) => {
        const next = ladder.next?.id === s.id;
        return (
          <span
            key={s.id}
            title={`${s.label}${s.solved ? " (solved)" : next ? " (next)" : ""}`}
            className={`h-1.5 rounded-[1px] ${s.label === "Challenge" ? "w-7" : "w-4"} ${
              s.solved ? "bg-slate-800" : next ? "bg-white ring-1 ring-inset ring-slate-800" : "bg-slate-200"
            }`}
          />
        );
      })}
    </div>
  );
}

const KIND_CHIP: Record<FeedPick["kind"], string> = {
  level: "border-slate-200 text-slate-500",
  more: "border-slate-200 text-slate-500",
  stretch: "border-amber-200 bg-amber-50 text-amber-800",
  explore: "border-sky-200 bg-sky-50 text-sky-800",
};

export interface LadderRow {
  ladder: FeedLadder;
  reasons?: string[];
  kind?: FeedPick["kind"];
  /** Under the name: "Next: Step 2" by default */
  detail?: string;
}

export function LadderRows({
  rows,
  opening,
  onOpen,
  queue,
  action = "Start",
  empty,
}: {
  rows: LadderRow[];
  opening: string | null;
  onOpen: (id: string) => void;
  queue?: { isQueued: (id: string) => boolean; onToggle: (ladder: FeedLadder) => void };
  action?: string;
  empty?: React.ReactNode;
}) {
  if (rows.length === 0) return <div className="py-10 text-center text-sm text-slate-500">{empty ?? "Nothing here yet."}</div>;
  return (
    <ul className="divide-y divide-slate-100">
      {rows.map(({ ladder, reasons = [], kind = "level", detail }) => {
        const target = ladder.next?.id ?? ladder.id;
        const done = ladder.next === null;
        const queued = queue?.isQueued(ladder.id) ?? false;
        const first = ladder.steps[0]?.difficulty;
        const last = ladder.steps[ladder.steps.length - 1]?.difficulty;
        return (
          <li key={ladder.id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-3 transition-colors hover:bg-slate-50 sm:grid-cols-[minmax(0,1fr)_170px_64px_auto]">
            <button type="button" className="col-start-1 row-start-1 min-w-0 text-left sm:col-start-auto sm:row-start-auto" onClick={() => onOpen(target)}>
              <span className="block truncate font-medium text-slate-900">{ladder.name}</span>
              <span className="mt-0.5 block truncate text-xs text-slate-500">
                {ladder.topic} · {detail ?? (done ? "All steps solved" : `Next: ${ladder.next!.label}`)}
              </span>
              {reasons.length > 0 && (
                <span className="mt-1 flex flex-wrap gap-1">
                  {reasons.map((r, i) => (
                    <span key={r} className={`rounded border px-1.5 py-px text-[11px] ${i === reasons.length - 1 ? KIND_CHIP[kind] : "border-slate-200 text-slate-500"}`}>{r}</span>
                  ))}
                </span>
              )}
            </button>
            <div className="col-span-2 flex items-center gap-3 sm:col-span-1">
              <FeedDots ladder={ladder} />
              <span className="tnum text-xs text-slate-500">{ladder.solvedCount}/{ladder.steps.length}</span>
            </div>
            <span className="tnum hidden whitespace-nowrap text-xs text-slate-500 sm:block" title={`Level ${first} at the first step, up to ${last} at the Challenge`}>
              <span className="sr-only">Levels </span>Lv {first}→{last}
            </span>
            <div className="col-start-2 row-start-1 flex items-center justify-end gap-1 sm:col-start-auto sm:row-start-auto">
              {queue && (
                <button
                  type="button"
                  onClick={() => queue.onToggle(ladder)}
                  className={`flex items-center gap-1 rounded-md p-2 text-xs transition-colors hover:bg-slate-100 sm:px-2 ${queued ? "text-slate-800" : "text-slate-500 hover:text-slate-800"}`}
                  title={queued ? "Remove from My queue" : "Save to My queue"}
                  aria-label={queued ? `Remove ${ladder.name} from My queue` : `Save ${ladder.name} to My queue`}
                  aria-pressed={queued}
                >
                  {queued ? <ListChecks className="h-4 w-4" aria-hidden /> : <ListPlus className="h-4 w-4" aria-hidden />}
                  <span className="hidden sm:inline" aria-hidden>{queued ? "Saved" : "Save"}</span>
                </button>
              )}
              <Button size="sm" variant="outline" className="h-8 min-w-[80px] text-[13px]" onClick={() => onOpen(target)} disabled={opening === target}>
                {done ? "Review" : action}
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function MyLadderRows({ items, opening, onOpen }: { items: MyLadder[]; opening: string | null; onOpen: (id: string) => void }) {
  return (
    <LadderRows
      rows={items.map((m) => ({
        ladder: m.ladder,
        detail: `${m.ladder.steps.length - m.ladder.solvedCount} step${m.ladder.steps.length - m.ladder.solvedCount === 1 ? "" : "s"} left · Next: ${m.ladder.next?.label ?? "—"} · ${timeAgo(m.lastActiveAt)}`,
      }))}
      opening={opening}
      onOpen={onOpen}
      action="Continue"
    />
  );
}

export function RetryRows({ items, opening, onOpen }: { items: RetryItem[]; opening: string | null; onOpen: (id: string) => void }) {
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((r) => (
        <li key={r.id} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50">
          <RotateCcw className="h-4 w-4 flex-shrink-0 text-slate-400" aria-hidden />
          <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onOpen(r.id)}>
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate font-medium text-slate-900">{r.name}</span>
              {r.stepLabel && <span className="flex-shrink-0 rounded border border-slate-200 px-1.5 py-px text-[11px] text-slate-600">{r.stepLabel}</span>}
            </span>
            <span className="mt-0.5 block truncate text-xs text-slate-500">
              {r.topic} · {r.wrongCount} wrong answer{r.wrongCount === 1 ? "" : "s"} · last tried {timeAgo(r.lastTriedAt)}
            </span>
          </button>
          <Button size="sm" variant="outline" className="h-8 min-w-[80px] text-[13px]" onClick={() => onOpen(r.id)} disabled={opening === r.id}>
            Try again
          </Button>
        </li>
      ))}
    </ul>
  );
}
