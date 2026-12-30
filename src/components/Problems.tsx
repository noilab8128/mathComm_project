// Problems page: every problem students can see, a page at a time (GET /api/problems).
//
// One row per problem. Ladder problems show their place in the ladder ("Step 2/5", "Challenge"), and the
// default order (newest) keeps a ladder's problems together, Step 1 to Challenge. "Challenges" shows one row per
// ladder. Search, filters, order and page stay in the address, so the back button and shared links keep them.
// The problem window (ProblemDialog) shows the ladder's learning path and moves between its steps.

"use client"
import React, { useState, useEffect, useCallback, useRef } from "react";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Loader2, Heart, Search, CheckCircle2 } from "lucide-react";
import { useLikes } from "@/hooks/useUserInteractions";
import { problemsAPI } from "@/lib/supabase";
import { DifficultyBadge } from "@/components/DifficultyRating";
import { ProblemDialog, convertSupabaseProblem, type ProblemDisplay } from "@/components/ProblemDialog";
import { Pagination } from "@/components/admin/Pagination";
import { STATS_CHANGED_EVENT } from "@/components/home/StatStrip";

/** Address parts this list owns (the dashboard drops them when another page opens) */
import { PROBLEM_SEARCH_EVENT } from "@/components/appNav";
import { draftKey, readDraft, writeDraft } from "@/lib/savedWork";
import { PENDING_ANSWER_DAYS, PENDING_ANSWER_KEY, type PendingAnswer } from "@/lib/shareLinks";
export const PROBLEM_LIST_PARAMS = ["search", "kind", "topic", "level", "status", "order", "pg", "per"];

type Kind = "all" | "challenge" | "step";
type Status = "all" | "todo" | "progress" | "solved";
type Sort = "newest" | "oldest" | "easiest" | "hardest" | "solved" | "liked";

interface Row {
  id: string;
  name: string;
  title: string;
  stepLabel: string | null;
  stepPos: number | null;
  stepTotal: number | null;
  isChallenge: boolean;
  difficulty: number;
  level: string;
  topic: string;
  categoryPath: string | null;
  likes: number;
  solvedBy: number;
  status: "todo" | "progress" | "solved" | null;
}

interface ListResponse {
  rows: Row[];
  total: number;
  all: number;
  page: number;
  size: number;
  totalPages: number;
  topics: string[];
  levels: string[];
}

interface Filters {
  q: string;
  kind: Kind;
  topic: string;
  level: string;
  status: Status;
  sort: Sort;
  page: number;
  size: number;
}

const DEFAULTS: Filters = { q: "", kind: "all", topic: "", level: "", status: "all", sort: "newest", page: 1, size: 20 };
const KINDS: { value: Kind; label: string }[] = [
  { value: "all", label: "All" },
  { value: "challenge", label: "Challenges" },
  { value: "step", label: "Steps" },
];
const SORT_LABELS: Record<Sort, string> = {
  newest: "Newest",
  oldest: "Oldest",
  easiest: "Easiest first",
  hardest: "Hardest first",
  solved: "Most solved",
  liked: "Most liked",
};

function readAddress(): Filters {
  if (typeof window === "undefined") return DEFAULTS;
  const sp = new URLSearchParams(window.location.search);
  const pick = <T extends string>(v: string | null, allowed: readonly T[], fallback: T) => (allowed.includes(v as T) ? (v as T) : fallback);
  return {
    q: sp.get("search") ?? "",
    kind: pick(sp.get("kind"), ["all", "challenge", "step"] as const, "all"),
    topic: sp.get("topic") ?? "",
    level: sp.get("level") ?? "",
    status: pick(sp.get("status"), ["all", "todo", "progress", "solved"] as const, "all"),
    sort: pick(sp.get("order"), Object.keys(SORT_LABELS) as Sort[], "newest"),
    page: Math.max(1, Number(sp.get("pg")) || 1),
    size: [10, 20, 50, 100].includes(Number(sp.get("per"))) ? Number(sp.get("per")) : 20,
  };
}

function writeAddress(f: Filters) {
  const sp = new URLSearchParams(window.location.search);
  const set = (key: string, value: string, fallback: string) => (value && value !== fallback ? sp.set(key, value) : sp.delete(key));
  set("search", f.q.trim(), "");
  set("kind", f.kind, DEFAULTS.kind);
  set("topic", f.topic, "");
  set("level", f.level, "");
  set("status", f.status, DEFAULTS.status);
  set("order", f.sort, DEFAULTS.sort);
  set("pg", String(f.page), "1");
  set("per", String(f.size), String(DEFAULTS.size));
  const next = `${window.location.pathname}${sp.size ? `?${sp}` : ""}`;
  if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(window.history.state, "", next);
}

/** "Step 2/5" for numbered steps, "Bridge · 3/6" for others, "Challenge" for the ladder's main problem */
function stepText(r: Row) {
  if (r.isChallenge) return "Challenge";
  if (!r.stepLabel) return null;
  return /^Step \d+$/i.test(r.stepLabel) ? `${r.stepLabel}/${r.stepTotal}` : `${r.stepLabel} · ${r.stepPos}/${r.stepTotal}`;
}

export default function Problems() {
  const { data: session, status: authStatus } = useSession();
  const signedIn = authStatus === "authenticated";
  const userId = session?.user?.id;
  const { likedIds, toggleLike } = useLikes();

  const [filters, setFilters] = useState<Filters>(readAddress);
  const [searchText, setSearchText] = useState(filters.q);
  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const listTop = useRef<HTMLDivElement>(null);

  // A filter change starts again from page 1
  const update = useCallback((patch: Partial<Filters>) => {
    setFilters((f) => ({ ...f, page: 1, ...patch }));
  }, []);

  // The header search, while this page is already open (src/components/appNav.ts)
  useEffect(() => {
    const onSearch = (e: Event) => {
      const q = String((e as CustomEvent<{ q?: string }>).detail?.q ?? "");
      setSearchText(q);
      update({ q });
    };
    window.addEventListener(PROBLEM_SEARCH_EVENT, onSearch);
    return () => window.removeEventListener(PROBLEM_SEARCH_EVENT, onSearch);
  }, [update]);

  // Search waits for a pause in typing
  useEffect(() => {
    if (searchText === filters.q) return;
    const t = setTimeout(() => update({ q: searchText }), 300);
    return () => clearTimeout(t);
  }, [searchText, filters.q, update]);

  useEffect(() => {
    writeAddress(filters);
    const ctrl = new AbortController();
    const sp = new URLSearchParams({
      page: String(filters.page),
      size: String(filters.size),
      sort: filters.sort,
      kind: filters.kind,
      status: filters.status,
    });
    if (filters.q.trim()) sp.set("q", filters.q.trim());
    if (filters.topic) sp.set("topic", filters.topic);
    if (filters.level) sp.set("level", filters.level);
    setLoading(true);
    fetch(`/api/problems?${sp}`, { signal: ctrl.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.json().catch(() => null))?.message || `Error ${r.status}`);
        return r.json() as Promise<ListResponse>;
      })
      .then((d) => {
        setData(d);
        setError(null);
        // The server moves an out-of-range page (e.g. after a filter) to the last one
        if (d.page !== filters.page) setFilters((f) => ({ ...f, page: d.page }));
      })
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === "AbortError") return;
        setError(e instanceof Error ? e.message : "Could not load problems");
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [filters, reloadKey]);

  // The problem window needs the full problem, read when a row is opened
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

  // ?open=<problem id>: open that problem once (public ladder and problem pages link here after sign-up,
  // src/lib/publicLadders.ts). Waits for the session, so an answer typed on the public problem page
  // (src/components/share/AnswerGate.tsx) can be put into the answer box first, as this student's draft.
  const pendingOpen = useRef<string | null>(null);
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const id = sp.get("open");
    if (!id) return;
    sp.delete("open");
    sp.delete("via"); // share source, already counted at onboarding (src/lib/shareLinks.ts)
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${sp.size ? `?${sp}` : ""}`);
    pendingOpen.current = id;
  }, []);
  useEffect(() => {
    if (authStatus === "loading") return;
    const id = pendingOpen.current;
    if (!id) return;
    pendingOpen.current = null;
    if (userId) {
      try {
        const raw = localStorage.getItem(PENDING_ANSWER_KEY);
        const pending = raw ? (JSON.parse(raw) as PendingAnswer) : null;
        const fresh = pending && Date.now() - pending.at < PENDING_ANSWER_DAYS * 24 * 60 * 60 * 1000;
        if (pending?.problemId === id && fresh && pending.answer) {
          const key = draftKey(userId, id);
          const draft = readDraft(key);
          writeDraft(key, { explanation: draft?.explanation ?? "", answer: pending.answer });
        }
        if (pending && (pending.problemId === id || !fresh)) localStorage.removeItem(PENDING_ANSWER_KEY);
      } catch {
        // storage blocked or an old entry: open the problem without it
      }
    }
    void openById(id); // once, on arrival
  }, [authStatus, userId]);

  const changePage = (page: number) => {
    setFilters((f) => ({ ...f, page }));
    listTop.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  const filtered = filters.q.trim() !== "" || filters.kind !== "all" || !!filters.topic || !!filters.level || filters.status !== "all";
  const clearFilters = () => {
    setSearchText("");
    setFilters((f) => ({ ...DEFAULTS, sort: f.sort, size: f.size }));
  };

  const selectClass = "h-9 rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-700 focus:border-slate-500 focus:outline-none";
  const segment = (active: boolean) =>
    `border-l border-slate-300 px-3 py-1.5 text-sm first:border-l-0 ${active ? "bg-slate-900 text-white" : "bg-white text-slate-600 hover:bg-slate-50"}`;
  const rows = data?.rows ?? [];
  const keepTogether = filters.sort === "newest" || filters.sort === "oldest";

  return (
    <div className="mx-auto w-full max-w-7xl p-4 sm:p-6">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Problems</h1>
          <p className="tnum mt-1 text-sm text-slate-500">
            {!data ? "Loading…" : filtered ? `${data.total.toLocaleString()} of ${data.all.toLocaleString()} problems` : `${data.all.toLocaleString()} problems`}
            {filtered && (
              <button type="button" onClick={clearFilters} className="ml-2 text-slate-700 underline underline-offset-2 hover:text-slate-900">
                Clear filters
              </button>
            )}
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-500">
          Sort
          <select value={filters.sort} onChange={(e) => update({ sort: e.target.value as Sort })} className={selectClass}>
            {(Object.keys(SORT_LABELS) as Sort[]).map((s) => <option key={s} value={s}>{SORT_LABELS[s]}</option>)}
          </select>
        </label>
      </header>

      {/* Toolbar */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-56">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search by title or topic"
            aria-label="Search problems"
            className="h-9 w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none"
          />
        </div>
        <div className="flex overflow-hidden rounded-md border border-slate-300" role="group" aria-label="Kind">
          {KINDS.map((k) => (
            <button key={k.value} type="button" onClick={() => update({ kind: k.value })} aria-pressed={filters.kind === k.value} className={segment(filters.kind === k.value)}>
              {k.label}
            </button>
          ))}
        </div>
        <div className="flex overflow-hidden rounded-md border border-slate-300" role="group" aria-label="Level">
          {["", ...(data?.levels ?? [])].map((l) => (
            <button key={l || "all"} type="button" onClick={() => update({ level: l })} aria-pressed={filters.level === l} className={segment(filters.level === l)}>
              {l || "All levels"}
            </button>
          ))}
        </div>
        <select value={filters.topic} onChange={(e) => update({ topic: e.target.value })} className={`${selectClass} max-w-[13rem]`} aria-label="Topic">
          <option value="">All topics</option>
          {(data?.topics ?? (filters.topic ? [filters.topic] : [])).map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        {signedIn && (
          <select value={filters.status} onChange={(e) => update({ status: e.target.value as Status })} className={selectClass} aria-label="My progress">
            <option value="all">Any progress</option>
            <option value="todo">Not started</option>
            <option value="progress">In progress</option>
            <option value="solved">Solved</option>
          </select>
        )}
      </div>

      {/* First load */}
      {!data && loading && (
        <div className="flex h-[360px] items-center justify-center rounded-md border border-slate-200 bg-white">
          <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 p-5">
          <div className="text-sm font-medium text-red-800">Could not load problems</div>
          <div className="mt-1 text-xs text-red-700">{error}</div>
          <Button onClick={() => { setError(null); setReloadKey((k) => k + 1); }} variant="outline" size="sm" className="mt-3">
            Retry
          </Button>
        </div>
      )}

      {openError && <p role="alert" className="mb-3 text-sm text-red-700">{openError}</p>}

      {/* Problem table */}
      {data && (
        <div ref={listTop} className="scroll-mt-4 overflow-hidden rounded-md border border-slate-200 bg-white" aria-busy={loading}>
          <div className="hidden grid-cols-[1fr_140px_80px_64px_96px] items-center gap-4 border-b border-slate-200 bg-slate-50 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.08em] text-slate-500 md:grid">
            <span>Problem</span>
            <span>Difficulty</span>
            <span className="text-right" title="Students with a correct answer">Solved by</span>
            <span className="text-right">Likes</span>
            <span />
          </div>
          <ul className={`transition-opacity ${loading ? "opacity-60" : ""}`}>
            {rows.map((r, i) => {
              const step = stepText(r);
              // Newest/Oldest keep a ladder together; a slightly darker line marks where the next one starts
              const newGroup = i > 0 && (!keepTogether || rows[i - 1].name !== r.name);
              return (
                <li key={r.id} className={i === 0 ? "" : newGroup ? "border-t border-slate-200" : "border-t border-slate-100"}>
                  <div className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3 transition-colors hover:bg-slate-50 md:grid-cols-[1fr_140px_80px_64px_96px]">
                    <button type="button" onClick={() => openById(r.id)} className="min-w-0 text-left">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate font-medium text-slate-900 hover:text-blue-800">{r.name}</span>
                        {step && (
                          <span
                            title={r.stepPos ? `${r.stepPos} of ${r.stepTotal} in this ladder` : undefined}
                            className={`tnum flex-shrink-0 rounded border px-1.5 py-px text-[11px] ${r.isChallenge ? "border-slate-800 font-medium text-slate-900" : "border-slate-200 text-slate-600"}`}
                          >
                            {step}
                          </span>
                        )}
                        {/* From 640px the status sits on the name line; on phones it moves to the line below so the
                            ladder name is not cut short (UX audit 2026-12-25, M3) */}
                        <span className="hidden sm:contents"><RowStatus status={r.status} /></span>
                      </span>
                      <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-slate-500">
                        <span className="contents sm:hidden"><RowStatus status={r.status} /></span>
                        <span className="truncate">{r.categoryPath ? r.categoryPath.split(" > ").join(" › ") : "Uncategorized"}</span>
                      </span>
                    </button>
                    <span className="col-start-1 md:col-start-auto">
                      <DifficultyBadge difficulty={r.difficulty} />
                    </span>
                    <span className="tnum hidden text-right text-xs text-slate-500 md:block">{r.solvedBy.toLocaleString()}</span>
                    <button
                      type="button"
                      onClick={() => toggleLike(r.id, (liked) => {
                        setData((d) => d && { ...d, rows: d.rows.map((x) => (x.id === r.id ? { ...x, likes: Math.max(0, x.likes + (liked ? 1 : -1)) } : x)) });
                      })}
                      className="tnum hidden min-h-6 items-center justify-end gap-1 py-1 text-xs text-slate-500 hover:text-slate-900 md:flex"
                      title={likedIds.has(r.id) ? "Unlike" : "Like"}
                      aria-label={likedIds.has(r.id) ? `Unlike ${r.name}` : `Like ${r.name}`}
                      aria-pressed={likedIds.has(r.id)}
                    >
                      <Heart className={`h-3.5 w-3.5 ${likedIds.has(r.id) ? "fill-slate-700 text-slate-700" : ""}`} aria-hidden="true" />
                      {r.likes}
                    </button>
                    <div className="col-start-2 row-span-2 row-start-1 flex justify-end md:col-start-auto md:row-span-1 md:row-start-auto">
                      <Button size="sm" variant="outline" className="h-8 min-w-[72px]" onClick={() => openById(r.id)} disabled={opening === r.id}>
                        {opening === r.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-label="Opening" /> : "Solve"}
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {rows.length === 0 && !loading && (
            <div className="py-12 text-center text-sm text-slate-500">
              {data.all === 0 ? "No problems yet." : (
                <>
                  No problems match these filters.
                  <div className="mt-3">
                    <Button variant="outline" size="sm" onClick={clearFilters}>Clear filters</Button>
                  </div>
                </>
              )}
            </div>
          )}

          {data.total > 0 && (
            <Pagination
              id="problems-page"
              currentPage={filters.page}
              pageSize={filters.size}
              totalCount={data.total}
              totalPages={data.totalPages}
              disabled={loading}
              itemLabel="problems"
              onPageChange={changePage}
              onPageSizeChange={(size) => update({ size })}
            />
          )}
        </div>
      )}

      <Dialog
        open={!!openProblem}
        onOpenChange={(o) => {
          if (!o) {
            setOpenProblem(null);
            setReloadKey((k) => k + 1); // the user may have just solved it
            window.dispatchEvent(new Event(STATS_CHANGED_EVENT)); // reload the sidebar numbers too
          }
        }}
      >
        {openProblem && <ProblemDialog key={openProblem.id} problem={openProblem} />}
      </Dialog>
    </div>
  );
}

/** "Solved" / "In progress" mark on a problem row (nothing when not started). */
function RowStatus({ status }: { status: string | null | undefined }) {
  if (status === "solved")
    return (
      <span className="inline-flex flex-shrink-0 items-center gap-1 text-[11px] font-medium text-emerald-700">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Solved
      </span>
    );
  if (status === "progress")
    return <span className="flex-shrink-0 rounded border border-amber-200 bg-amber-50 px-1.5 py-px text-[11px] text-amber-800">In progress</span>;
  return null;
}
