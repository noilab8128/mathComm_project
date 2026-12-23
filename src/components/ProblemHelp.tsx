"use client"
// Hint and Theory buttons under the problem statement (decisions 2026-10-11, docs/OPERATING_POLICY.md):
//  - Hint: hints written in advance (public.problem_hints, members-only API), revealed one at a time. Free.
//  - Theory: our own short card for the problem's topic (src/lib/theory.ts) with AoPS Wiki / Wikipedia links.

import React, { useEffect, useState } from "react";
import { BookOpen, ExternalLink, Lightbulb, Loader2 } from "lucide-react";
import { theoryFor } from "@/lib/theory";

export default function ProblemHelp({ problemId, subdomainId }: { problemId: string; subdomainId?: number | null }) {
  const [hints, setHints] = useState<string[] | null>(null); // null = not loaded yet
  const [shown, setShown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [hintError, setHintError] = useState<string | null>(null);
  // One panel at a time: the hints or the theory card. The Hint button shows and hides the hints already revealed;
  // "Next hint" inside reveals one more (2026-12-23).
  const [open, setOpen] = useState<"hint" | "theory" | null>(null);
  const card = theoryFor(subdomainId);

  useEffect(() => {
    setHints(null);
    setShown(0);
    setHintError(null);
    setOpen(null);
  }, [problemId]);

  const loadHints = async () => {
    setLoading(true);
    setHintError(null);
    try {
      const res = await fetch(`/api/problems/hints?problemId=${encodeURIComponent(problemId)}`);
      if (!res.ok) throw new Error(res.status === 401 ? "Sign in to see hints." : "Hints could not be loaded.");
      const data = (await res.json()) as { hints: string[] };
      setHints(data.hints || []);
      setShown(data.hints?.length ? 1 : 0);
    } catch (err) {
      setHintError(err instanceof Error ? err.message : "Hints could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  const toggleHints = () => {
    if (open === "hint") {
      setOpen(null);
      return;
    }
    setOpen("hint");
    if (hints === null && !loading) loadHints();
  };

  const total = hints?.length ?? 0;
  const allShown = hints !== null && shown >= total;
  // Plain buttons: the shared outline Button takes dark-mode colours that would hide the pressed state
  const tabClass = (active: boolean) =>
    `inline-flex h-8 items-center rounded-md border px-2.5 text-[13px] font-medium shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 disabled:opacity-50 ${
      active ? "border-slate-900 bg-slate-900 text-white hover:bg-slate-800" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900"
    }`;

  return (
    <div className="mb-6">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={toggleHints} aria-expanded={open === "hint"} className={tabClass(open === "hint")}>
          {loading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Lightbulb className="mr-1.5 h-4 w-4" />}
          Hint
          {total > 0 && <span className="tnum ml-1.5 font-mono text-[11px] opacity-70">{shown}/{total}</span>}
        </button>
        {card && (
          <button
            type="button"
            onClick={() => setOpen((o) => (o === "theory" ? null : "theory"))}
            aria-expanded={open === "theory"}
            className={tabClass(open === "theory")}
          >
            <BookOpen className="mr-1.5 h-4 w-4" /> Theory
          </button>
        )}
      </div>

      {open === "hint" && (
        <section aria-label="Hints" className="mt-3 rounded-md border border-slate-200 bg-white px-4 py-3 text-sm">
          {hintError && <p className="text-red-600">{hintError}</p>}
          {loading && <p className="text-slate-500">Loading hints…</p>}
          {hints !== null && total === 0 && <p className="text-slate-500">There is no hint for this problem yet.</p>}
          {hints !== null && shown > 0 && (
            <ol className="space-y-2">
              {hints.slice(0, shown).map((h, i) => (
                <li key={i} className="border-l-2 border-amber-300 pl-3 leading-relaxed text-slate-700">
                  <span className="font-medium text-slate-900">Hint {i + 1}. </span>
                  {h}
                </li>
              ))}
            </ol>
          )}
          {hints !== null && total > 0 && (
            <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-100 pt-2.5">
              <span className="text-xs text-slate-500">{allShown ? "That was the last hint." : `${total - shown} more ${total - shown === 1 ? "hint" : "hints"}`}</span>
              {!allShown && (
                <button
                  type="button"
                  onClick={() => setShown((n) => Math.min(n + 1, total))}
                  className="inline-flex h-7 items-center rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                >
                  Next hint ({shown + 1} of {total})
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {card && open === "theory" && (
        <section aria-label="Theory" className="mt-3 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
          <h4 className="font-semibold text-slate-900">{card.title}</h4>
          <p className="mt-1 leading-relaxed text-slate-700">{card.summary}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 leading-relaxed text-slate-700">
            {card.keyIdeas.map((k) => (
              <li key={k}>{k}</li>
            ))}
          </ul>
          <p className="mt-2 leading-relaxed text-slate-700">
            <span className="font-medium text-slate-900">Example. </span>
            {card.example}
          </p>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
            {card.links.map((l) => (
              <a
                key={l.url}
                href={l.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[13px] text-slate-700 underline underline-offset-2 hover:text-slate-900"
              >
                {l.label} <ExternalLink className="h-3 w-3" />
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
