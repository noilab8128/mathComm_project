"use client";
import React, { useState, useEffect, useMemo, useRef } from "react";
import { useSession } from "next-auth/react";
import { DialogClose, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Send, Loader2, Heart, GitBranch, CheckCircle2, AlertCircle, RefreshCcw, ArrowRight, X } from "lucide-react";
import MathPreview from "@/components/MathPreview";
import { latexToHtml } from "@/lib/latexHtml";
import LadderExtras from "@/components/LadderExtras";
import LadderGuide from "@/components/LadderGuide";
import ProblemHelp from "@/components/ProblemHelp";
import LatexHelp from "@/components/LatexHelp";
import SavedSolution from "@/components/SavedSolution";
import { clearDraft, draftKey as makeDraftKey, readDraft, writeDraft, type SavedSubmission, type SavedWork } from "@/lib/savedWork";
import { DifficultyBadge } from "@/components/DifficultyRating";
import { getDifficultyLabel, calculateXP, type Problem as SupabaseProblem, problemHierarchiesAPI, problemsAPI } from "@/lib/supabase";
import { useLikes } from "@/hooks/useUserInteractions";
import ShareButton from "@/components/share/ShareButton";

// -------------------------------------------------------
// Types
// -------------------------------------------------------
export interface ProblemDisplay {
  id: string;
  title: string;
  level: string;
  age: string;
  xp: number;
  difficulty: string;
  difficulty_score: number;
  tags: string[];
  unlocked: boolean;
  content: string;
  hint?: string;
  solution?: string;
  category_path?: string;
  subdomain_id?: number | null; // category_level3, picks the Theory card
  source?: string | null;
  likes_count?: number;
  starts_count?: number;
  completes_count?: number;
  /** Public number (problems.problem_no): the shareable address /problems/<number> (2026-12-30) */
  problem_no?: number | null;
}

interface GradingFeedback {
  criterion: string;
  comment: string;
  hint?: string;
}

interface GradingResult {
  scores: {
    accuracy: number;
    communication: number;
    logic: number;
    presentation: number;
    justification: number;
  };
  totalScore: number;
  maxScore: number;
  feedback: GradingFeedback[];
  overallSummary: string;
  isCorrect: boolean;
}

// -------------------------------------------------------
// Utility: Convert Supabase Problem to display format
// -------------------------------------------------------
export function convertSupabaseProblem(sp: SupabaseProblem): ProblemDisplay {
  // @ts-ignore - solutions might be joined
  const solutions = sp.solutions;
  const solutionContent = solutions && solutions.length > 0 ? solutions[0].content : null;

  return {
    id: sp.id,
    title: sp.title,
    level: sp.level || getDifficultyLabel(sp.difficulty),
    age: sp.age_range || "All Ages",
    xp: calculateXP(sp.difficulty), // problems.xp was dropped; XP comes from difficulty
    difficulty: getDifficultyLabel(sp.difficulty),
    difficulty_score: sp.difficulty,
    tags: sp.tags || (sp.category_path ? sp.category_path.split(' > ') : []),
    unlocked: true, 
    content: sp.content,
    hint: undefined, 
    solution: solutionContent || undefined,
    category_path: sp.category_path || undefined,
    subdomain_id: sp.category_level3 ?? null,
    source: sp.source || null,
    // @ts-ignore
    likes_count: sp.likes_count ?? 0,
    // @ts-ignore
    starts_count: sp.starts_count ?? 0,
    // @ts-ignore
    completes_count: sp.completes_count ?? 0,
    problem_no: (sp as { problem_no?: number | null }).problem_no ?? null, // not in the generated types yet
  };
}

/** True from 1024px (Tailwind lg), where the window has its side column */
function useWideLayout() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return wide;
}

/** Sources that are our own ladder sets, not a competition: not shown to students */
const INTERNAL_SOURCE = /mathquest/i;

/**
 * Level tags ("AMC 10", "AIME / junior olympiad", ...) say how hard a step is, not where it comes from: every
 * problem is original. Students read them as a source, so they are not shown (2026-12-26). They stay in the
 * database: the nightly checks and the review page use them for the step level.
 */
const LEVEL_TAG = /\b(kangaroo|mathcounts|amc|aime|olympiad)\b/i;

/** "Cutting Colours — Step 2" -> "Step 2" (the ladder name is already on screen) */
const stepName = (title: string) => title.split(" — ").pop() || title;

// -------------------------------------------------------
// Sub-component: Learning Path Item
// -------------------------------------------------------
function LearningPathItem({
  title,
  isCurrent = false,
  isFinal = false,
  isLast = false,
  isSolved = false,
}: {
  title: string;
  isCurrent?: boolean;
  /** The student has solved this problem */
  isSolved?: boolean;
  /** The top (final) problem of the path */
  isFinal?: boolean;
  /** Last row: no connector line below the marker */
  isLast?: boolean;
}) {
  return (
    <div className="relative flex gap-3">
      {/* Marker + connector */}
      <div className="relative flex w-4 flex-shrink-0 justify-center">
        {!isLast && <span className="absolute top-5 bottom-[-4px] w-px bg-slate-200" aria-hidden />}
        <span
          className={`relative z-10 mt-1.5 h-3 w-3 rounded-full border ${
            isCurrent ? "border-slate-900 bg-slate-900" : isFinal ? "border-slate-700 bg-white" : "border-slate-300 bg-white"
          }`}
          aria-hidden
        />
      </div>
      <div
        className={`mb-1 min-w-0 flex-1 rounded-md px-2.5 py-1.5 transition-colors ${
          isCurrent ? "bg-white shadow-[0_0_0_1px_rgb(15_23_42)]" : "hover:bg-white"
        }`}
      >
        <div className="flex items-center gap-1.5">
          <div className={`truncate text-[13px] ${isCurrent ? "font-semibold text-slate-900" : "text-slate-700"}`} title={title}>
            {title}
          </div>
          {isSolved && <CheckCircle2 className="h-3.5 w-3.5 flex-shrink-0 text-emerald-600" aria-label="Solved" />}
        </div>
        {(isCurrent || isFinal) && (
          <div className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.08em] text-slate-500">
            {isCurrent ? "Current" : ""}{isCurrent && isFinal ? " · " : ""}{isFinal ? "Final problem" : ""}
          </div>
        )}
      </div>
    </div>
  );
}

// -------------------------------------------------------
// Sub-component: Hierarchy Panel
// Shows the whole path from the top (final) problem down to the easiest step. The path stays
// the same while the student moves between steps; only the "current step" mark moves.
// -------------------------------------------------------
type PathNode = { problem: ProblemDisplay; depth: number };
type LearningPathRoute = { id: string; nodes: PathNode[] };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const byOrderDesc = (a: any, b: any) => b.sequence_order - a.sequence_order;

async function loadRoutes(openedProblem: ProblemDisplay): Promise<{ root: ProblemDisplay; routes: LearningPathRoute[] }> {
  // 1. Climb to the top problem (each problem has at most one parent).
  let root = openedProblem;
  const climbed = new Set([root.id]);
  for (;;) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const parents: any[] = await problemHierarchiesAPI.getParents(root.id);
    const parent = parents?.[0]?.parent_problem;
    if (!parent || climbed.has(parent.id)) break;
    root = convertSupabaseProblem(parent);
    climbed.add(root.id);
  }

  // 2. Load every level below the top problem.
  const seen = new Set([root.id]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const childrenOf = new Map<string, any[]>();
  let level = [root.id];
  while (level.length > 0) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const results: any[][] = await Promise.all(level.map((id) => problemHierarchiesAPI.getChildren(id)));
    const next: string[] = [];
    level.forEach((id, i) => {
      const rels = (results[i] || []).filter((rel) => rel.child_problem && !seen.has(rel.child_problem.id));
      rels.forEach((rel) => { seen.add(rel.child_problem.id); next.push(rel.child_problem.id); });
      childrenOf.set(id, rels);
    });
    level = next;
  }

  // 3. A route is one full path from the top problem down. Where a problem splits into several
  //    solutions (parent_solution_id), each choice is a separate route.
  const groupKey = (rel: { parent_solution_id: string | null }) => rel.parent_solution_id || "default";
  const splits = [...childrenOf.entries()]
    .map(([id, rels]) => ({ id, keys: [...new Set(rels.map(groupKey))] }))
    .filter((node) => node.keys.length > 1);

  let choices: Record<string, string>[] = [{}];
  for (const node of splits) {
    choices = choices.flatMap((c) => node.keys.map((key) => ({ ...c, [node.id]: key }))).slice(0, 16);
  }

  const flatten = (id: string, depth: number, choice: Record<string, string>): PathNode[] =>
    (childrenOf.get(id) || [])
      .filter((rel) => !(id in choice) || groupKey(rel) === choice[id])
      .sort(byOrderDesc)
      .flatMap((rel) => [
        { problem: convertSupabaseProblem(rel.child_problem), depth },
        ...flatten(rel.child_problem.id, depth + 1, choice),
      ]);

  const routes: LearningPathRoute[] = [];
  for (const choice of choices) {
    const nodes = flatten(root.id, 1, choice);
    const id = nodes.map((n) => n.problem.id).join(",");
    if (!routes.some((r) => r.id === id)) routes.push({ id, nodes });
  }
  return { root, routes };
}

function HierarchyPanel({
  openedProblem,
  currentId,
  onSelect,
  solvedIds,
  onPathChange,
}: {
  openedProblem: ProblemDisplay;
  currentId: string;
  onSelect: (problem: ProblemDisplay) => void;
  solvedIds: Set<string>;
  /** The problems as shown, final problem first; the window's Next button goes one row up (2026-12-23). */
  onPathChange?: (shown: ProblemDisplay[]) => void;
}) {
  const [root, setRoot] = useState<ProblemDisplay>(openedProblem);
  const [routes, setRoutes] = useState<LearningPathRoute[]>([]);
  const [activeRoute, setActiveRoute] = useState("");
  const [loading, setLoading] = useState(true);

  // Built once per opened problem, so it does not change when the student clicks a step.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    loadRoutes(openedProblem)
      .then((result) => {
        if (cancelled) return;
        setRoot(result.root);
        setRoutes(result.routes);
        const withOpened = result.routes.find((r) => r.nodes.some((n) => n.problem.id === openedProblem.id));
        setActiveRoute((withOpened || result.routes[0]).id);
      })
      .catch((err) => console.error("Failed to fetch hierarchy:", err))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openedProblem.id]);

  // Follow the current step if it is not on the route being shown.
  useEffect(() => {
    const onRoute = (r?: LearningPathRoute) => r?.nodes.some((n) => n.problem.id === currentId);
    if (currentId === root.id || onRoute(routes.find((r) => r.id === activeRoute))) return;
    const route = routes.find(onRoute);
    if (route) setActiveRoute(route.id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId, routes]);

  useEffect(() => {
    if (loading) return;
    const shown = routes.find((r) => r.id === activeRoute)?.nodes ?? [];
    onPathChange?.([root, ...shown.map((n) => n.problem)]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, routes, activeRoute, root]);

  if (loading) {
    return (
      <div className="flex flex-col items-center py-12 gap-3">
        <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
        <span className="text-xs text-slate-400">Loading path…</span>
      </div>
    );
  }

  const nodes = routes.find((r) => r.id === activeRoute)?.nodes ?? [];

  return (
    <div className="flex flex-col">
      {routes.length > 1 && (
        <div className="sticky top-0 z-20 mb-4 bg-slate-50 pb-1">
          <div className="mb-1.5 text-[11px] text-slate-500">This problem has {routes.length} solution paths</div>
          <Tabs value={activeRoute} onValueChange={setActiveRoute} className="w-full">
            <TabsList className="grid h-auto w-full grid-cols-2 gap-0 rounded-md border border-slate-200 bg-white p-0">
              {routes.map((route, idx) => (
                <TabsTrigger
                  key={route.id}
                  value={route.id}
                  className="h-8 rounded-none border-l border-slate-200 text-xs text-slate-600 first:border-l-0 data-[state=active]:bg-slate-900 data-[state=active]:text-white data-[state=active]:shadow-none"
                >
                  Path {idx + 1}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>
      )}

      <div className="w-full pb-4">
        <button className="block w-full text-left" onClick={() => onSelect(root)}>
          <LearningPathItem title={root.title} isCurrent={root.id === currentId} isFinal isLast={nodes.length === 0} isSolved={solvedIds.has(root.id)} />
        </button>

        {nodes.length === 0 ? (
          <p className="mt-4 rounded-md border border-dashed border-slate-200 px-4 py-6 text-center text-xs leading-relaxed text-slate-500">
            No easier steps are linked to this problem.
          </p>
        ) : (
          nodes.map(({ problem, depth }, i) => (
            <button
              key={problem.id}
              className="block w-full text-left"
              style={{ paddingLeft: `${(depth - 1) * 14}px` }}
              onClick={() => onSelect(problem)}
            >
              <LearningPathItem title={problem.title} isCurrent={problem.id === currentId} isLast={i === nodes.length - 1} isSolved={solvedIds.has(problem.id)} />
            </button>
          ))
        )}
      </div>
    </div>
  );
}


// -------------------------------------------------------
// Component: ProblemDialog
// -------------------------------------------------------
// Keyboard focus (UX audit 2026-12-25, M5): the window opens with focus on itself, so Enter cannot like the problem
// by accident (the like button used to get it), and on close focus goes back to the button or link that opened it.
// The browser loses track of that button by itself because Solve is disabled while the problem loads.
let lastOpener: HTMLElement | null = null;
if (typeof document !== "undefined") {
  const remember = (el: Element | null) => {
    const opener = el?.closest?.("button, a") as HTMLElement | null;
    if (opener && !opener.closest("[role=dialog]")) lastOpener = opener;
  };
  document.addEventListener("pointerdown", (e) => remember(e.target as Element), true);
  document.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") remember(document.activeElement); }, true);
}

// Lists mount one ProblemDialog per row, but only the opened one should load anything: DialogContent renders its
// children only while the dialog is open, so all state, effects and requests live in ProblemDialogBody.
export function ProblemDialog({ problem }: { problem: ProblemDisplay }) {
  return (
    <DialogContent
      showCloseButton={false}
      onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); }}
      onCloseAutoFocus={(e) => { if (lastOpener?.isConnected) { e.preventDefault(); lastOpener.focus(); } }}
      className="flex h-[100dvh] w-screen max-w-none flex-col overflow-hidden rounded-none border-0 bg-white p-0 shadow-xl sm:h-[90vh] sm:w-[98vw] sm:max-w-[1400px] sm:rounded-lg sm:border sm:border-slate-200"
    >
      <ProblemDialogBody problem={problem} />
      <DialogClose
        aria-label="Close (Esc)"
        title="Close (Esc)"
        className="absolute right-3 top-3 z-30 inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
      >
        <X className="h-4 w-4" />
      </DialogClose>
    </DialogContent>
  );
}

function ProblemDialogBody({ problem: initialProblem }: { problem: ProblemDisplay }) {
  const [currentProblem, setCurrentProblem] = useState<ProblemDisplay>(initialProblem);

  const [solutionDraft, setSolutionDraft] = useState("");
  // Problem text and the explanation preview are turned into HTML here, no server call (2026-12-23); the preview
  // follows the editor once typing pauses.
  const problemHtml = useMemo(() => latexToHtml(currentProblem.content || ""), [currentProblem.content]);
  const [previewText, setPreviewText] = useState("");
  const previewHtml = useMemo(() => latexToHtml(previewText), [previewText]);
  useEffect(() => {
    const t = setTimeout(() => setPreviewText(solutionDraft), 400);
    return () => clearTimeout(t);
  }, [solutionDraft]);
  // Steps as shown in the learning path (final problem first), and how many students solved this problem
  const [pathOrder, setPathOrder] = useState<ProblemDisplay[]>([]);
  const [solvedBy, setSolvedBy] = useState<number | null>(null);

  // New Grading State
  const [isGrading, setIsGrading] = useState(false);
  const [gradingResult, setGradingResult] = useState<GradingResult | null>(null);
  const [showGradingResult, setShowGradingResult] = useState(false);

  // Short answer (checked against the stored answer by /api/check-answer, no AI)
  const [shortAnswer, setShortAnswer] = useState("");
  const [isChecking, setIsChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<
    { kind: "correct" | "wrong" | "error"; message: string } | null
  >(null);

  // Saved work (decision 2026-10-25): the student's submissions to this problem, unsent drafts kept in this
  // browser, and which problems of the path are solved.
  const { data: session } = useSession();
  const userId = session?.user?.id;
  const draftKey = userId ? makeDraftKey(userId, currentProblem.id) : null;
  const loadedDraftKey = useRef<string | null>(null);
  const [saved, setSaved] = useState<SavedWork | null>(null);
  const [solveAgain, setSolveAgain] = useState(false);
  const [restored, setRestored] = useState<null | "draft" | "last">(null);
  const [solvedIds, setSolvedIds] = useState<Set<string>>(new Set());

  const recordResult = (entry: SavedSubmission) => {
    if (entry.isCorrect && !saved?.solved) setSolvedBy((n) => (n === null ? n : n + 1));
    setSaved((prev) => ({
      solved: !!prev?.solved || entry.isCorrect,
      attempts: (prev?.attempts ?? 0) + 1,
      solvedWith: entry.isCorrect ? entry : prev?.solvedWith ?? null,
      firstSolvedAt: prev?.firstSolvedAt ?? (entry.isCorrect ? entry.createdAt : null),
      last: entry,
    }));
    if (entry.isCorrect) {
      if (draftKey) clearDraft(draftKey);
      setRestored(null);
      setSolveAgain(false);
      setSolvedIds((ids) => new Set(ids).add(currentProblem.id));
    }
  };

  // Open another problem of the ladder (used by the Problem analysis flow)
  const openProblemById = async (id: string) => {
    try {
      const p = await problemsAPI.getById(id);
      if (p) setCurrentProblem(convertSupabaseProblem(p as SupabaseProblem));
    } catch (err) {
      console.error("Failed to open problem:", err);
    }
  };

  const checkShortAnswer = async () => {
    if (!shortAnswer.trim() || isChecking) return;
    setIsChecking(true);
    setCheckResult(null);
    try {
      const res = await fetch("/api/check-answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          problemId: currentProblem.id,
          answer: shortAnswer,
          explanation: solutionDraft.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        recordResult({
          mode: "short_answer",
          answer: shortAnswer.trim(),
          explanation: solutionDraft.trim() || null,
          isCorrect: !!data.isCorrect,
          createdAt: new Date().toISOString(),
        });
      }
      if (!res.ok) {
        setCheckResult({ kind: "error", message: data.message || "The answer could not be checked." });
      } else if (data.isCorrect) {
        setCheckResult({
          kind: "correct",
          message: data.alreadySolved
            ? "Correct. You had already solved this one, so no new XP."
            : `Correct! +${data.xpEarned} XP`,
        });
      } else {
        setCheckResult({ kind: "wrong", message: "Not yet. Check your work and try again." });
      }
    } catch {
      setCheckResult({ kind: "error", message: "The answer could not be checked. Please try again." });
    } finally {
      setIsChecking(false);
    }
  };

  const { likedIds, toggleLike } = useLikes();
  // Like count shown by the heart; moves with each click instead of staying at the count from when it opened
  const [likeCount, setLikeCount] = useState(initialProblem.likes_count ?? 0);
  useEffect(() => {
    setLikeCount(currentProblem.likes_count ?? 0);
  }, [currentProblem.id, currentProblem.likes_count]);
  const wide = useWideLayout();

  // Reset local state when initialProblem changes (if the whole dialog is reopened with a different problem)
  useEffect(() => {
    setCurrentProblem(initialProblem);
  }, [initialProblem.id]);

  const handleSubmitSolution = async () => {
    if (!solutionDraft.trim() || isGrading) return;

    try {
      setIsGrading(true);
      setCheckResult(null);
      // The server reads the problem text from the database by problemId (2026-11-20)
      const response = await fetch("/api/grade-solution", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          problemId: currentProblem.id,
          studentSolution: solutionDraft
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Grading failed.");
      }

      setGradingResult(data.gradingResult);
      setShowGradingResult(true);
      recordResult({
        mode: "written",
        answer: null,
        explanation: solutionDraft.trim(),
        isCorrect: !!data.gradingResult?.isCorrect,
        createdAt: new Date().toISOString(),
      });
    } catch (error) {
      // Shown under the form: sign-in expired, too many submissions (429), too long, ...
      console.error("Grading error:", error);
      setCheckResult({
        kind: "error",
        message: error instanceof Error ? error.message : "Your solution could not be graded. Please try again.",
      });
    } finally {
      setIsGrading(false);
    }
  };

  // One Submit button: a filled answer is checked (the explanation is saved with it, not graded);
  // an empty answer sends the explanation to AI grading, for proof problems.
  const isBusy = isChecking || isGrading;
  const submitAll = () => {
    if (isBusy) return;
    if (shortAnswer.trim()) checkShortAnswer();
    else if (solutionDraft.trim()) handleSubmitSolution();
  };

  useEffect(() => {
    // Clear solution draft when switching problems
    setSolutionDraft("");
    setPreviewText("");
    setGradingResult(null);
    setShowGradingResult(false);
    setShortAnswer("");
    setCheckResult(null);
  }, [currentProblem?.id, currentProblem?.content]);

  // Load the student's work on this problem: the unsent draft, else the last wrong attempt; and the saved
  // submissions. Opening a problem also marks it as started (it then shows as "in progress").
  useEffect(() => {
    let cancelled = false;
    setSaved(null);
    setSolvedBy(null);
    setSolveAgain(false);
    setRestored(null);
    const draft = draftKey ? readDraft(draftKey) : null;
    if (draft) {
      setSolutionDraft(draft.explanation);
      setShortAnswer(draft.answer);
      setRestored("draft");
    }
    loadedDraftKey.current = draftKey;
    if (!userId) return;

    fetch("/api/user/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ problemId: currentProblem.id }),
    }).catch(() => {});

    fetch(`/api/user/submissions?problemId=${encodeURIComponent(currentProblem.id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((work: (SavedWork & { solvedBy?: number }) | null) => {
        if (cancelled || !work) return;
        setSaved(work);
        setSolvedBy(typeof work.solvedBy === "number" ? work.solvedBy : null);
        if (!draft && !work.solved && work.last) {
          const last = work.last;
          setSolutionDraft((d) => d || last.explanation || "");
          setShortAnswer((a) => a || last.answer || "");
          setRestored("last");
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentProblem.id, draftKey]);

  // Keep the draft while the student types (only after this problem's draft was loaded)
  useEffect(() => {
    if (!draftKey || loadedDraftKey.current !== draftKey) return;
    const t = setTimeout(() => writeDraft(draftKey, { explanation: solutionDraft, answer: shortAnswer }), 400);
    return () => clearTimeout(t);
  }, [draftKey, solutionDraft, shortAnswer]);

  // Solved marks in the learning path
  useEffect(() => {
    if (!userId) return;
    fetch("/api/user/progress")
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => p && setSolvedIds(new Set(p.solvedIds || [])))
      .catch(() => {});
  }, [userId]);

  // Tags that repeat the category path above, or name the ladder, add nothing (2026-12-23)
  const pathParts = (currentProblem.category_path || "").split(" > ");
  const ladderName = currentProblem.title.split(" — ")[0];
  const shownTags = (currentProblem.tags || []).filter(
    (t) => !pathParts.includes(t) && t.toLowerCase() !== "ladder" && t !== ladderName && !LEVEL_TAG.test(t),
  );
  const pathIndex = pathOrder.findIndex((p) => p.id === currentProblem.id);
  const nextProblem = pathIndex > 0 ? pathOrder[pathIndex - 1] : null;
  const isSolvedHere = !!saved?.solved || solvedIds.has(currentProblem.id);

  return (
    // Below 1024px the window is one scrolling column (problem, then the path); from 1024px the path sits on the right.
    <div className="scroll-thin flex h-full flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      {/* Main Problem/Solution Column (Left) */}
      <div className="flex min-w-0 flex-col lg:flex-1">
        <div className="scroll-thin px-5 py-5 sm:px-8 sm:py-7 lg:flex-1 lg:overflow-y-auto">
            <DialogHeader className="space-y-0 pb-4 pr-10 text-left">
              {/* One line: where the problem sits, how hard, XP, source and tags (2026-12-23) */}
              <div className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                {currentProblem.category_path && <span>{currentProblem.category_path.split(" > ").join(" › ")}</span>}
                {currentProblem.difficulty_score !== undefined && <DifficultyBadge difficulty={currentProblem.difficulty_score} />}
                <span className="tnum font-mono">{currentProblem.xp} XP</span>
                {currentProblem.source && !INTERNAL_SOURCE.test(currentProblem.source) && <span>Source: {currentProblem.source}</span>}
                {shownTags.map((t: string, idx: number) => (
                  <span key={`${currentProblem.id}-tag-${idx}`} className="rounded border border-slate-200 px-1.5 py-px text-[11px] text-slate-500">{t}</span>
                ))}
              </div>
              <div className="flex items-start justify-between gap-4">
                <DialogTitle className="text-xl font-semibold leading-snug tracking-tight text-slate-900">
                  {currentProblem.title}
                </DialogTitle>
                {/* Like and Share sit together on the right (2026-12-30) */}
                <div className="flex flex-shrink-0 items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => toggleLike(currentProblem.id, (liked) => setLikeCount((n) => Math.max(0, n + (liked ? 1 : -1))))}
                  aria-pressed={likedIds.has(currentProblem.id)}
                  aria-label={likedIds.has(currentProblem.id) ? `Liked, ${likeCount} likes` : `Like this problem, ${likeCount} likes`}
                  title={likedIds.has(currentProblem.id) ? "Liked (click to undo)" : "Like this problem"}
                  className={`h-8 flex-shrink-0 gap-1.5 rounded-md px-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 ${likedIds.has(currentProblem.id) ? "text-slate-900" : ""}`}
                >
                  <Heart className={`h-4 w-4 ${likedIds.has(currentProblem.id) ? "fill-current" : ""}`} />
                  <span className="tnum font-mono text-xs">{likeCount}</span>
                </Button>
                {/* Share (2026-12-30): links to the public problem page; "I solved…" once solved. Never the answer. */}
                {currentProblem.problem_no ? (
                  <ShareButton
                    problemId={currentProblem.id}
                    no={currentProblem.problem_no}
                    title={currentProblem.title}
                    solved={isSolvedHere}
                    className="inline-flex h-8 flex-shrink-0 items-center gap-1.5 rounded-md px-2 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                  />
                ) : null}
                </div>
              </div>
            </DialogHeader>

            <section aria-label="Problem statement" className="mb-6 border-l-2 border-slate-900 pl-5">
              {problemHtml ? (
                <MathPreview html={problemHtml} className="font-serif text-[17px] leading-[1.7] text-slate-900" />
              ) : (
                <div className="italic text-slate-400">No problem content available.</div>
              )}
            </section>

            {!wide && <ProblemHelp problemId={currentProblem.id} subdomainId={currentProblem.subdomain_id} />}

            {/* One form: the explanation (LaTeX, saved, not graded) and the answer (checked).
                With no answer, the explanation goes to AI grading (proof problems). */}
            <section aria-label="Your solution" className="flex flex-col gap-3">
              {showGradingResult && gradingResult ? (
                <div className="rounded-md border border-slate-200">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
                    <div className="max-w-2xl">
                      <div className="flex items-center gap-2">
                        {gradingResult.isCorrect ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <AlertCircle className="h-4 w-4 text-amber-600" />
                        )}
                        <h3 className="text-sm font-semibold text-slate-900">
                          {gradingResult.isCorrect ? "Correct" : "Not yet correct"}
                        </h3>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{gradingResult.overallSummary}</p>
                    </div>
                    <div className="text-right">
                      <div className="tnum text-2xl font-semibold text-slate-900">
                        {gradingResult.totalScore}<span className="text-base text-slate-400"> / {gradingResult.maxScore}</span>
                      </div>
                      <div className="text-[11px] text-slate-500">Total score</div>
                    </div>
                  </div>

                  <table className="w-full text-sm">
                    <tbody className="divide-y divide-slate-100">
                      {Object.entries(gradingResult.scores).map(([key, score]) => (
                        <tr key={key}>
                          <td className="px-5 py-2 capitalize text-slate-600">{key.replace(/_/g, " ")}</td>
                          <td className="w-40 px-5 py-2">
                            <div className="h-1 bg-slate-100">
                              <div className="h-1 bg-slate-800" style={{ width: `${Math.max(0, Math.min(10, Number(score))) * 10}%` }} />
                            </div>
                          </td>
                          <td className="tnum w-16 px-5 py-2 text-right font-mono text-slate-900">{score}<span className="text-slate-400">/10</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {gradingResult.feedback.length > 0 && (
                    <div className="border-t border-slate-200 px-5 py-4">
                      <div className="mb-3 text-[11px] font-medium uppercase tracking-[0.08em] text-slate-500">Feedback</div>
                      <ol className="space-y-4">
                        {gradingResult.feedback.map((f, idx) => (
                          <li key={idx} className="text-sm">
                            <div className="font-medium text-slate-900">{f.criterion}</div>
                            <p className="mt-0.5 leading-relaxed text-slate-600">{f.comment}</p>
                            {f.hint && (
                              <p className="mt-2 border-l-2 border-slate-300 pl-3 text-[13px] leading-relaxed text-slate-600">
                                <span className="font-medium text-slate-800">Hint. </span>{f.hint}
                              </p>
                            )}
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  <div className="flex justify-end border-t border-slate-200 px-5 py-3">
                    <Button
                      variant="outline"
                      onClick={() => setShowGradingResult(false)}
                      className="h-9 gap-2 rounded-md border-slate-300 text-slate-700 hover:text-slate-900"
                    >
                      <RefreshCcw className="h-4 w-4" /> Back to editor
                    </Button>
                  </div>
                </div>
              ) : saved?.solved && saved.solvedWith && !solveAgain ? (
                <SavedSolution
                  submission={saved.solvedWith}
                  attempts={saved.attempts}
                  solvedAt={saved.firstSolvedAt ?? saved.solvedWith.createdAt}
                  note={checkResult?.kind === "correct" ? checkResult.message : null}
                  onSolveAgain={() => {
                    const prev = saved.solvedWith;
                    setSolutionDraft((d) => d || prev?.explanation || "");
                    setCheckResult(null);
                    setSolveAgain(true);
                  }}
                />
              ) : (
                <>
                  {restored && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                      <span>
                        {restored === "draft"
                          ? "Your unsent work on this problem was restored."
                          : "Your last attempt is loaded. Change it and submit again."}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSolutionDraft("");
                          setShortAnswer("");
                          setCheckResult(null);
                          setRestored(null);
                        }}
                        className="text-slate-500 underline-offset-2 hover:text-slate-900 hover:underline"
                      >
                        Start over
                      </button>
                    </div>
                  )}
                  <form
                    className="flex flex-wrap items-end gap-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      submitAll();
                    }}
                  >
                    <div className="w-48">
                      <label className="text-sm font-medium text-slate-900" htmlFor="short-answer">Answer</label>
                      <Input
                        id="short-answer"
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="e.g. 42 or 3/8"
                        value={shortAnswer}
                        onChange={(e) => {
                          setShortAnswer(e.target.value);
                          setCheckResult(null);
                        }}
                        className="tnum mt-1 h-9 rounded-md border-slate-300 font-mono focus-visible:ring-slate-400"
                      />
                    </div>
                    <Button
                      type="submit"
                      disabled={isBusy || (!shortAnswer.trim() && !solutionDraft.trim())}
                      className="h-9 min-w-[120px] rounded-md bg-slate-900 px-5 text-sm text-white hover:bg-slate-800"
                    >
                      {isGrading ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Grading…
                        </>
                      ) : isChecking ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Checking…
                        </>
                      ) : (
                        <>
                          Submit <Send className="ml-2 h-3.5 w-3.5" />
                        </>
                      )}
                    </Button>
                  </form>
                  {checkResult && (
                    <p
                      role="status"
                      className={`flex items-center gap-1.5 text-sm ${
                        checkResult.kind === "correct"
                          ? "text-emerald-700"
                          : checkResult.kind === "wrong"
                            ? "text-amber-700"
                            : "text-red-600"
                      }`}
                    >
                      {checkResult.kind === "correct" ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        <AlertCircle className="h-4 w-4" />
                      )}
                      {checkResult.message}
                    </p>
                  )}
                  <p className="text-xs text-slate-500">
                    Answers are checked right away. A proof with no number answer: leave Answer empty and submit your explanation.
                  </p>

                  {/* Explanation: saved with the answer (or graded, for a proof). Preview follows as you type. */}
                  <div className="mt-2">
                    <div className="mb-1.5 flex flex-wrap items-baseline gap-x-2">
                      <span className="text-sm font-medium text-slate-900">Your explanation</span>
                      <span className="text-xs text-slate-500">optional · saved with your answer · math in LaTeX</span>
                    </div>
                    <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-2">
                      <textarea
                        aria-label="Your explanation"
                        className="h-[200px] w-full resize-none rounded-md border border-slate-200 bg-white p-4 font-mono text-[13px] leading-relaxed text-slate-800 outline-none transition-colors placeholder:text-slate-400 focus:border-slate-400"
                        placeholder="Explain how you solved it. Use $...$ for math, e.g. $x^2 + 1$."
                        value={solutionDraft}
                        onChange={(e) => setSolutionDraft(e.target.value)}
                      />
                      <div className="flex h-[200px] flex-col overflow-hidden rounded-md border border-slate-200 bg-white">
                        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-1.5">
                          <span className="text-xs text-slate-500">Preview</span>
                          {previewText !== solutionDraft && <span className="text-[11px] text-slate-400">Updating…</span>}
                        </div>
                        <div className="scroll-thin flex-1 overflow-y-auto p-4 font-serif text-[15px] leading-relaxed text-slate-900">
                          {previewHtml ? (
                            <MathPreview html={previewHtml} />
                          ) : (
                            <div className="flex h-full items-center justify-center font-sans text-sm text-slate-400">
                              Your explanation appears here as you type.
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <LatexHelp
                    onInsert={(example) => setSolutionDraft((d) => (d.trim() ? `${d.trimEnd()}\n\n${example}` : example))}
                  />
                </>
              )}
            </section>

            {nextProblem && isSolvedHere && !solveAgain && !(showGradingResult && gradingResult) && (
              <div className="mt-4 flex justify-end">
                <Button
                  onClick={() => setCurrentProblem(nextProblem)}
                  className="h-9 gap-2 rounded-md bg-slate-900 px-4 text-sm text-white hover:bg-slate-800"
                >
                  Next: {stepName(nextProblem.title)} <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            )}

            {!wide && (
              <>
                <LadderGuide problemId={currentProblem.id} onOpenProblem={openProblemById} />
                <LadderExtras problemId={currentProblem.id} />
              </>
            )}
          </div>
      </div>

      {/* Learning Path Column (Right) */}
      <div className="flex w-full flex-shrink-0 flex-col border-t border-slate-200 bg-slate-50 lg:min-h-0 lg:w-[340px] lg:border-l lg:border-t-0">
        <div className="border-b border-slate-200 px-5 py-4">
          <h3 className="flex items-center gap-2 text-[13px] font-semibold text-slate-900">
            <GitBranch className="h-4 w-4 text-slate-400" />
            Learning path
          </h3>
        </div>
        <div className="scroll-thin px-4 py-4 lg:flex-1 lg:overflow-y-auto">
          <HierarchyPanel
              openedProblem={initialProblem}
              currentId={currentProblem.id}
              onSelect={setCurrentProblem}
              solvedIds={solvedIds}
              onPathChange={setPathOrder}
            />
          {/* From 1024px the help for this problem sits here, beside the problem, so the answer stays near the top
              (2026-12-23). Narrower screens keep it in the main column. */}
          {wide && (
            <div className="border-t border-slate-200 pt-4">
              <ProblemHelp problemId={currentProblem.id} subdomainId={currentProblem.subdomain_id} />
              <LadderGuide problemId={currentProblem.id} onOpenProblem={openProblemById} />
              <LadderExtras problemId={currentProblem.id} stacked />
            </div>
          )}
        </div>
        <dl className="tnum grid grid-cols-2 border-t border-slate-200 bg-white text-center">
          <div className="border-r border-slate-200 px-4 py-3">
            <dt className="text-[11px] text-slate-500">Solved by</dt>
            <dd className="text-base font-semibold text-slate-900">{solvedBy ?? "–"}</dd>
          </div>
          <div className="px-4 py-3">
            <dt className="text-[11px] text-slate-500">Attempted by</dt>
            <dd className="text-base font-semibold text-slate-900">{currentProblem.starts_count ?? 0}</dd>
          </div>
        </dl>
      </div>

    </div>
  );
}
