"use client"
// Home's right column (below the lists on small screens): Today, Getting started (new users), Your fields,
// Community, New ladders. Data from GET /api/home (src/lib/homeFeedTypes.ts).
import { forgetShared } from "@/lib/sharedFetch";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Progress } from "@/components/ui/progress";
import { CheckCircle2, Circle, Flame, MessageSquare, Sparkles, X } from "lucide-react";
import type { CommunityNote, CommunityPostLink, FeedLadder, FieldInfo, TodayInfo } from "@/lib/homeFeedTypes";
import { timeAgo } from "./FeedLists";

const card = "rounded-md border border-slate-200 bg-white p-4";
const cardTitle = "text-[13px] font-semibold text-slate-900";
const cardLink = "text-[11px] text-slate-500 hover:text-slate-900";

// ---------------------------------------------------------------------------
// Getting started — for new users (fewer than 3 solved), until hidden
// ---------------------------------------------------------------------------
const CHECKLIST_DISMISSED_KEY = "mq-home-checklist-dismissed";

export function GettingStartedCard({ steps, onDismiss }: { steps: { label: string; done: boolean }[]; onDismiss: () => void }) {
  const doneCount = steps.filter((s) => s.done).length;
  return (
    <div className={card}>
      <div className="flex items-start justify-between">
        <div>
          <h3 className={cardTitle}>Getting started</h3>
          <div className="tnum mt-0.5 text-xs text-slate-500">{doneCount} of {steps.length} done</div>
        </div>
        <button type="button" onClick={onDismiss} className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" title="Hide" aria-label="Hide Getting started">
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <Progress value={(doneCount / steps.length) * 100} className="mt-3 h-1 rounded-none bg-slate-100 [&>div]:bg-slate-900" />
      <ul className="mt-3 space-y-2">
        {steps.map((s) => (
          <li key={s.label} className={`flex items-center gap-2 text-sm ${s.done ? "text-slate-400 line-through" : "text-slate-700"}`}>
            {s.done ? <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden /> : <Circle className="h-4 w-4 text-slate-300" aria-hidden />}
            <span>{s.label}{s.done && <span className="sr-only"> (done)</span>}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function useChecklistDismissed() {
  const [dismissed, setDismissed] = useState(true); // hidden until storage is read, so it never flashes
  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(CHECKLIST_DISMISSED_KEY) === "1");
    } catch {
      setDismissed(false);
    }
  }, []);
  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(CHECKLIST_DISMISSED_KEY, "1");
    } catch {
      /* storage unavailable */
    }
  };
  return { dismissed, dismiss };
}

// ---------------------------------------------------------------------------
// Today — the daily goal. The streak number itself is in the left menu (or the number line on small screens),
// so here it is only part of the sentence (days in a row with an answer, Korean date).
// ---------------------------------------------------------------------------
export function TodayCard({ today }: { today: TodayInfo }) {
  const { solvedToday, goal, currentStreak, longestStreak, activeToday, weekXp = 0, weekGoal = 150 } = today;
  const weekDone = weekXp >= weekGoal;
  const done = solvedToday >= goal;
  const message = done
    ? `Today's goal is done. ${currentStreak > 1 ? `${currentStreak} days in a row.` : "Come back tomorrow to keep it going."}`
    : currentStreak > 0 && !activeToday
      ? `Answer a problem today to keep your ${currentStreak}-day streak.`
      : currentStreak > 0
        ? `Streak kept today. Solve ${goal - solvedToday} problem${goal - solvedToday === 1 ? "" : "s"} to reach today's goal.`
        : `Solve ${goal} problem${goal === 1 ? "" : "s"} today to start a streak.`;
  const best = longestStreak > Math.max(1, currentStreak) ? ` Best: ${longestStreak} days.` : "";
  return (
    <section aria-label="Today" className={card}>
      <div className="flex items-baseline justify-between">
        <h3 className={cardTitle}>Today&apos;s goal</h3>
        <span className="tnum text-xs text-slate-500">{Math.min(solvedToday, goal)}/{goal} solved</span>
      </div>
      <div className="mt-3 h-1.5 bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(solvedToday, goal)} aria-label="Today's goal">
        <div className={`h-1.5 ${done ? "bg-emerald-600" : "bg-slate-900"}`} style={{ width: `${Math.min(100, (solvedToday / goal) * 100)}%` }} />
      </div>
      <p className="mt-2.5 flex gap-1.5 text-xs leading-relaxed text-slate-600">
        {done ? (
          <CheckCircle2 className="mt-px h-3.5 w-3.5 flex-shrink-0 text-emerald-600" aria-hidden />
        ) : (
          <Flame className={`mt-px h-3.5 w-3.5 flex-shrink-0 ${currentStreak > 0 ? "text-amber-600" : "text-slate-400"}`} aria-hidden />
        )}
        <span>{message}{best}</span>
      </p>
      {/* Weekly XP goal (2026-12-30): your own pace, not a ranking; resets Monday 00:00 Korea time */}
      <div className="mt-4 border-t border-slate-100 pt-3">
        <div className="flex items-baseline justify-between">
          <span className="text-xs font-medium text-slate-700">This week</span>
          <span className="tnum text-xs text-slate-500">{weekXp.toLocaleString()}/{weekGoal} XP</span>
        </div>
        <div className="mt-2 h-1.5 bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={weekGoal} aria-valuenow={Math.min(weekXp, weekGoal)} aria-label="This week's XP goal">
          <div className={`h-1.5 ${weekDone ? "bg-emerald-600" : "bg-slate-900"}`} style={{ width: `${Math.min(100, (weekXp / weekGoal) * 100)}%` }} />
        </div>
        <p className="mt-1.5 text-[11px] text-slate-500">{weekDone ? "Weekly goal reached. Anything more is a bonus." : "About four Medium problems a week. Starts again on Monday."}</p>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Your fields — rating per field, the level recommendations aim at, the weakest field
// ---------------------------------------------------------------------------
export function FieldsCard({ fields }: { fields: FieldInfo[] }) {
  if (fields.length === 0) return null;
  // Fields with answers get a row each; the rest share one line, so a new student does not see five rows of "0 RP"
  const active = fields.filter((f) => f.answered > 0 || f.rp > 0);
  const shown = active.slice(0, 5);
  const notStarted = fields.filter((f) => !(f.answered > 0 || f.rp > 0));
  const notStartedLevels = new Set(notStarted.map((f) => f.target));
  const anyAnswers = active.length > 0;
  const weakest = fields.find((f) => f.weakest);
  return (
    <section aria-label="Your fields" className={card}>
      <div className="flex items-baseline justify-between">
        <h3 className={cardTitle}>Your fields</h3>
        <Link href="/dashboard/stats" className={cardLink}>Statistics →</Link>
      </div>
      <ul className={shown.length > 0 ? "mt-3 space-y-2.5" : "hidden"}>
        {shown.map((f) => (
          <li key={f.id} className="text-xs">
            <div className="flex items-baseline justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-slate-800" title={f.name}>{f.name}</span>
                {f.weakest && <span className="flex-shrink-0 rounded border border-amber-200 bg-amber-50 px-1 py-px text-[10px] text-amber-800">Practice</span>}
              </span>
              <span className="tnum flex-shrink-0 text-slate-500" title={f.targetFrom === "solved" ? "From the problems you solved" : f.targetFrom === "chosen" ? "The level you chose" : "Default level"}>
                Lv {f.target}
              </span>
            </div>
            <div className="tnum mt-0.5 text-[11px] text-slate-500">
              {f.tier} · {f.rp} RP{f.answered > 0 ? ` · ${f.accuracy}% correct` : ""}
            </div>
          </li>
        ))}
      </ul>
      {notStarted.length > 0 && (
        <div className={`text-xs ${shown.length > 0 ? "mt-3 border-t border-slate-100 pt-3" : "mt-3"}`}>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-slate-500">{shown.length > 0 ? "Not started yet" : "No answers yet"}</span>
            {notStartedLevels.size === 1 && (
              <span className="tnum flex-shrink-0 text-slate-500" title="The level recommendations start from">Lv {notStarted[0].target}</span>
            )}
          </div>
          <p className="mt-0.5 leading-relaxed text-slate-700">
            {notStarted.map((f, i) => (
              <span key={f.id}>
                {i > 0 && ", "}
                {f.name}
                {notStartedLevels.size > 1 && <span className="tnum text-slate-500"> (Lv {f.target})</span>}
              </span>
            ))}
          </p>
        </div>
      )}
      <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
        {weakest
          ? `${weakest.name} has your lowest correct rate. Recommendations still follow your level there.`
          : anyAnswers
            ? "Levels follow the problems you solve in each field."
            : "Levels start from what you chose when signing up and change as you solve problems."}
      </p>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Community — the latest notes for you, and new posts about problems you are working on
// ---------------------------------------------------------------------------
const NOTE_TEXT: Record<CommunityNote["kind"], string> = {
  comment: "commented on",
  reply: "replied in",
  accepted: "accepted your answer in",
  hidden: "A moderator hid your writing in",
};

export function CommunityCard({ unread, notes, posts }: { unread: number; notes: CommunityNote[]; posts: CommunityPostLink[] }) {
  const router = useRouter();
  const openNote = (n: CommunityNote) => {
    if (!n.read) {
      fetch("/api/community/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: [n.id] }) }).catch(() => {});
      forgetShared("/api/community/notifications"); // the bell's kept count is out of date now
    }
    if (n.postId) router.push(`/dashboard/community/${n.postId}${n.commentId && n.kind !== "hidden" ? `#comment-${n.commentId}` : ""}`);
  };
  const empty = notes.length === 0 && posts.length === 0;
  return (
    <section aria-label="Community" className={card}>
      <div className="flex items-baseline justify-between">
        <h3 className={`flex items-center gap-1.5 ${cardTitle}`}>
          Community
          {unread > 0 && <span className="tnum rounded-full bg-slate-900 px-1.5 text-[10px] font-medium leading-4 text-white">{unread} new</span>}
        </h3>
        <Link href="/dashboard?page=community" className={cardLink}>Open →</Link>
      </div>
      {empty ? (
        <p className="mt-2 text-xs leading-relaxed text-slate-500">No new replies. Ask about a problem or help someone else in Community.</p>
      ) : (
        <ul className="mt-2 space-y-1">
          {notes.map((n) => (
            <li key={n.id}>
              <button type="button" onClick={() => openNote(n)} className="w-full rounded px-1.5 py-1.5 text-left text-xs hover:bg-slate-50">
                <span className={`line-clamp-2 ${n.read ? "text-slate-600" : "font-medium text-slate-900"}`}>
                  {n.kind === "hidden" ? NOTE_TEXT.hidden : `${n.actorName ?? "Someone"} ${NOTE_TEXT[n.kind]}`} &ldquo;{n.postTitle}&rdquo;
                </span>
                <span className="text-[11px] text-slate-400">{timeAgo(n.createdAt)}</span>
              </button>
            </li>
          ))}
          {posts.map((p) => (
            <li key={p.postId}>
              <Link href={`/dashboard/community/${p.postId}`} className="flex gap-1.5 rounded px-1.5 py-1.5 text-xs hover:bg-slate-50">
                <MessageSquare className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-slate-400" aria-hidden />
                <span className="min-w-0">
                  <span className="line-clamp-2 text-slate-800">{p.title}</span>
                  <span className="text-[11px] text-slate-400">On {p.problemName} · {p.commentsCount} comment{p.commentsCount === 1 ? "" : "s"} · {timeAgo(p.createdAt)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// New ladders — added in the last 7 days, else the latest three
// ---------------------------------------------------------------------------
export function NewLaddersCard({ thisWeek, items, onOpen }: { thisWeek: boolean; items: { ladder: FeedLadder; addedAt: string }[]; onOpen: (id: string) => void }) {
  if (items.length === 0) return null;
  return (
    <section aria-label="New ladders" className={card}>
      <h3 className={`flex items-center gap-1.5 ${cardTitle}`}>
        <Sparkles className="h-3.5 w-3.5 text-slate-400" aria-hidden />
        {thisWeek ? "New this week" : "Recently added"}
      </h3>
      {!thisWeek && <p className="mt-0.5 text-[11px] text-slate-500">No new ladders in the last 7 days.</p>}
      <ul className="mt-2 space-y-1">
        {items.map(({ ladder, addedAt }) => (
          <li key={ladder.id}>
            <button type="button" onClick={() => onOpen(ladder.next?.id ?? ladder.id)} className="w-full rounded px-1.5 py-1.5 text-left text-xs hover:bg-slate-50">
              <span className="block truncate font-medium text-slate-800">{ladder.name}</span>
              <span className="text-[11px] text-slate-500">
                {ladder.topic} · {ladder.steps.length} steps · {new Date(addedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
