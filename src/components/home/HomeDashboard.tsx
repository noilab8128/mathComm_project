"use client"
// Home: the first page after signing in (2026-12-22 redesign; the classic page is still at ?home=classic).
//
// It answers "what should I do now?": one Continue panel with the page's only main button, then short lists
// (recommended for you, my queue, ladders in progress, problems to try again). The right column has today's goal
// and streak, your fields, Community news and new ladders; on small screens these follow the lists.
// Everything comes from one request, GET /api/home (src/lib/homeFeed.ts); the full list is on the Problems page.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { Dialog } from "@/components/ui/dialog";
import { ListPlus } from "lucide-react";
import { ProblemDialog, convertSupabaseProblem, type ProblemDisplay } from "@/components/ProblemDialog";
import { useMyQueue } from "@/hooks/useUserInteractions";
import { calculateXP, problemsAPI } from "@/lib/supabase";
import type { FeedLadder, HomeFeed } from "@/lib/homeFeedTypes";
import { ContinuePanel } from "./ContinuePanel";
import { SidebarStats, STATS_CHANGED_EVENT } from "./StatStrip";
import { LadderRows, MyLadderRows, RetryRows } from "./FeedLists";
import { CommunityCard, FieldsCard, GettingStartedCard, NewLaddersCard, TodayCard, useChecklistDismissed } from "./SidePanel";

type FeedTab = "for-you" | "queue";
const TAB_KEY = "mq-home-tab";

function Section({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section aria-label={title}>
      <div className="mb-2.5">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
      </div>
      <div className="overflow-hidden rounded-md border border-slate-200 bg-white">{children}</div>
    </section>
  );
}

/** "Good morning, name" and today's date: the page title (moved here from the header, 2026-12-22).
 *  Set after mount, since it depends on the viewer's local time, which the server does not know. */
function Greeting() {
  const { data: session } = useSession();
  const [now, setNow] = useState<{ text: string; date: string } | null>(null);
  useEffect(() => {
    const hour = new Date().getHours();
    setNow({
      text: hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening",
      date: new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }),
    });
  }, []);
  const firstName = session?.user?.name?.split(" ")[0];
  return (
    <div className="mb-4 flex min-h-7 flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
      <h1 className="text-lg font-semibold tracking-tight text-slate-900">
        {now ? `${now.text}${firstName ? `, ${firstName}` : ""}` : <span className="sr-only">Home</span>}
      </h1>
      {now && <span className="text-xs text-slate-500">{now.date}</span>}
    </div>
  );
}

/** Grey blocks in the page's shape while it loads */
function HomeSkeleton() {
  const block = "animate-pulse rounded-md border border-slate-200 bg-white";
  return (
    <div className="mx-auto w-full max-w-[1280px] p-4 sm:p-6 lg:p-8" aria-busy="true" aria-label="Loading your home page">
      <Greeting />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-6">
          <div className={`${block} h-[300px]`} />
          <div className={`${block} h-[360px]`} />
        </div>
        <div className="hidden space-y-4 xl:block">
          <div className={`${block} h-[150px]`} />
          <div className={`${block} h-[220px]`} />
        </div>
      </div>
    </div>
  );
}

export default function HomeDashboard() {
  const [feed, setFeed] = useState<HomeFeed | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/home");
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.message || `Error ${res.status}`);
      setFeed(await res.json());
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Could not load your home page");
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const { queue, addToQueue, removeFromQueue } = useMyQueue();
  const { dismissed: checklistDismissed, dismiss: dismissChecklist } = useChecklistDismissed();

  const [tab, setTab] = useState<FeedTab>("for-you");
  useEffect(() => {
    try {
      if (localStorage.getItem(TAB_KEY) === "queue") setTab("queue");
    } catch {
      /* storage unavailable */
    }
  }, []);
  const selectTab = (t: FeedTab) => {
    setTab(t);
    try {
      localStorage.setItem(TAB_KEY, t);
    } catch {
      /* storage unavailable */
    }
  };

  // The problem window needs the whole problem, read when something is opened
  const [openProblem, setOpenProblem] = useState<ProblemDisplay | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const openById = async (id: string) => {
    setOpening(id);
    setOpenError(null);
    try {
      setOpenProblem(convertSupabaseProblem(await problemsAPI.getById(id)));
    } catch {
      setOpenError("Could not open this problem. Please try again.");
    } finally {
      setOpening(null);
    }
  };

  const browseProblems = () => window.dispatchEvent(new CustomEvent("navigate-to-page", { detail: { page: "problems" } }));

  // Every ladder the page knows about, to show queued ladders and to match queue entries saved by a step's id
  const { ladderById, ladderOfQueued } = useMemo(() => {
    const byId = new Map<string, FeedLadder>();
    const ofQueued = new Map<string, FeedLadder>();
    if (feed) {
      const add = (l: FeedLadder | null | undefined) => {
        if (l) byId.set(l.id, l);
      };
      add(feed.continue?.ladder);
      feed.forYou.forEach((p) => add(p.ladder));
      feed.myLadders.forEach((m) => add(m.ladder));
      feed.newLadders.items.forEach((n) => add(n.ladder));
      feed.queue.forEach((q) => {
        add(q.ladder);
        ofQueued.set(q.queuedId, q.ladder);
      });
    }
    return { ladderById: byId, ladderOfQueued: ofQueued };
  }, [feed]);
  const queuedFor = (ladderId: string) => queue.find((q) => q.id === ladderId || ladderOfQueued.get(q.id)?.id === ladderId);
  const queueControl = {
    isQueued: (id: string) => !!queuedFor(id),
    onToggle: (l: FeedLadder) => {
      const q = queuedFor(l.id);
      if (q) removeFromQueue(q.id);
      else {
        const d = l.steps[l.steps.length - 1]?.difficulty ?? 5;
        addToQueue({ id: l.id, title: l.name, difficulty: d, xp: calculateXP(d), category_path: l.categoryPath ?? undefined });
      }
    },
  };

  if (!feed && !loadError) return <HomeSkeleton />;
  if (!feed) {
    return (
      <div className="mx-auto w-full max-w-[1280px] p-4 sm:p-6 lg:p-8">
        <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {loadError}{" "}
          <button type="button" className="underline underline-offset-2" onClick={() => { setLoadError(null); load(); }}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  const checklist = [
    { label: "Choose your interests", done: feed.hasInterests },
    { label: "Open your first problem", done: feed.startedAny },
    { label: "Solve a problem", done: feed.solvedCount > 0 },
    { label: "Save a ladder to My queue", done: queue.length > 0 },
  ];
  const showChecklist = !checklistDismissed && feed.solvedCount < 3 && checklist.some((c) => !c.done);

  const queueRows = queue
    .map((q) => ladderById.get(q.id) ?? ladderOfQueued.get(q.id))
    .filter((l, i, all): l is FeedLadder => !!l && all.findIndex((x) => x?.id === l.id) === i);

  const sideCards = (
    <>
      <FieldsCard fields={feed.fields} />
      <CommunityCard {...feed.community} />
      <NewLaddersCard {...feed.newLadders} onOpen={openById} />
    </>
  );

  return (
    <div className="mx-auto w-full max-w-[1280px] p-4 sm:p-6 lg:p-8">
      <Greeting />
      {feed.stage === "new" && (
        <p className="mb-4 text-sm text-slate-500">
          <span className="font-medium text-slate-900">Welcome to Math Quest.</span> Start with a short warm-up. Each ladder climbs one idea at a time.
        </p>
      )}
      {openError && <p role="alert" className="mb-4 text-sm text-red-700">{openError}</p>}

      {/* Key numbers: in the left menu from 1024px wide, one short line here otherwise */}
      <div className="mb-4 lg:hidden">
        <SidebarStats variant="compact" />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-7">
          <ContinuePanel item={feed.continue} opening={opening} onOpen={openById} onBrowse={browseProblems} />

          <div className="space-y-4 xl:hidden">
            <TodayCard today={feed.today} />
            {showChecklist && <GettingStartedCard steps={checklist} onDismiss={dismissChecklist} />}
          </div>

          <section aria-label="Recommended for you">
            <div className="mb-2.5">
              <h2 className="text-base font-semibold text-slate-900">Recommended for you</h2>
              <p className="mt-0.5 text-xs text-slate-500">Picked from your fields and level, with one step up and one new field.</p>
            </div>
            <div className="overflow-hidden rounded-md border border-slate-200 bg-white">
              <div role="tablist" aria-label="Recommended" className="flex gap-1 border-b border-slate-200 px-4 pt-1">
                {([
                  ["for-you", "For you"],
                  ["queue", `My queue (${queue.length}/5)`],
                ] as [FeedTab, string][]).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={tab === key}
                    onClick={() => selectTab(key)}
                    className={`-mb-px border-b-2 px-3 py-2.5 text-sm transition-colors ${
                      tab === key ? "border-slate-900 font-medium text-slate-900" : "border-transparent text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {tab === "for-you" ? (
                <LadderRows
                  rows={feed.forYou.map((p) => ({ ladder: p.ladder, reasons: p.reasons, kind: p.kind }))}
                  opening={opening}
                  onOpen={openById}
                  queue={queueControl}
                  empty="No new ladders to suggest right now."
                />
              ) : (
                <LadderRows
                  rows={queueRows.map((l) => ({ ladder: l }))}
                  opening={opening}
                  onOpen={openById}
                  queue={queueControl}
                  empty={
                    <span className="flex flex-col items-center gap-2">
                      <ListPlus className="h-5 w-5 text-slate-300" aria-hidden />
                      Save up to 5 ladders to come back to with the save button on a ladder.
                    </span>
                  }
                />
              )}
              <button
                type="button"
                className="h-10 w-full border-t border-slate-100 text-[13px] text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                onClick={browseProblems}
              >
                Browse all {feed.ladderCount} ladders in Problems →
              </button>
            </div>
          </section>

          {feed.myLadders.length > 0 && (
            <Section title="Ladders in progress" sub="Pick up a ladder you have started.">
              <MyLadderRows items={feed.myLadders} opening={opening} onOpen={openById} />
            </Section>
          )}

          {feed.retry.length > 0 && (
            <Section title="Try again" sub="Problems you answered wrong before. A fresh look often helps.">
              <RetryRows items={feed.retry} opening={opening} onOpen={openById} />
            </Section>
          )}

          <div className="space-y-4 xl:hidden">{sideCards}</div>
        </div>

        <aside className="hidden space-y-4 xl:block" aria-label="Your day">
          <TodayCard today={feed.today} />
          {showChecklist && <GettingStartedCard steps={checklist} onDismiss={dismissChecklist} />}
          {sideCards}
        </aside>
      </div>

      <Dialog
        open={!!openProblem}
        onOpenChange={(o) => {
          if (!o) {
            setOpenProblem(null);
            load(); // the student may have just solved it
            window.dispatchEvent(new Event(STATS_CHANGED_EVENT)); // reload the sidebar numbers too
          }
        }}
      >
        {openProblem && <ProblemDialog key={openProblem.id} problem={openProblem} />}
      </Dialog>
    </div>
  );
}
