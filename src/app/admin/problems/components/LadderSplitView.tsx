"use client";

// Two-pane view of the problem list (added 2026-12-18, "Ladders" tab): the ladders and single problems of the
// current page on the left, the chosen one on the right with every step in climbing order and its text.
// The List and Learning path tabs are unchanged; to remove this view, revert the commit that added this file.
import React from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import MathPreview from "@/components/MathPreview";
import { problemCode, shortDate } from "@/lib/problemIds";
import type { StructuredCode } from "@/lib/problemCodes";
import { Problem } from "../types";

interface LadderSplitViewProps {
    /** Top problems of the current page: a ladder's Challenge or a single problem */
    units: Problem[];
    /** Every loaded problem, including the steps below the units */
    problems: Problem[];
    onEdit: (problem: Problem) => void;
    onDelete: (id: string) => void;
    /** Structured codes ("AL-B26-0000234-01") by problem id */
    codes: Map<string, StructuredCode>;
    /** Shown under both panes (the page bar) */
    footer?: React.ReactNode;
}

/**
 * Height of the view: at least the height of the visible admin area (2026-12-19: the short "no page scroll" version
 * showed too little), so the page scrolls a little and then the two panes fill the window, each scrolling on its own.
 * Measured from the scrolling admin content area; follows window resizes and changes above the view.
 */
function useFillHeight(ref: React.RefObject<HTMLDivElement | null>) {
    const [height, setHeight] = React.useState<number | null>(null);
    React.useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        let scroller: HTMLElement | null = el.parentElement;
        while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
        if (!scroller) return;
        const sc = scroller;
        const measure = () => {
            const top = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop;
            // Everything under the view up to the end of the scroller: padding, borders and margins of the boxes around it
            let below = 0;
            for (let e: HTMLElement | null = el.parentElement; e && e !== sc; e = e.parentElement) {
                const cs = getComputedStyle(e);
                below += (parseFloat(cs.paddingBottom) || 0) + (parseFloat(cs.borderBottomWidth) || 0) + (parseFloat(cs.marginBottom) || 0);
            }
            below += parseFloat(getComputedStyle(sc).paddingBottom) || 0;
            // At least as tall as the visible area (minus a small gap), so a whole ladder fits once the page is
            // scrolled down to it; on a tall window it simply fills the space left under the filters
            const fill = Math.floor(sc.clientHeight - top - below);
            setHeight(Math.max(fill, Math.floor(sc.clientHeight - below - 32), 420));
        };
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(sc);
        if (sc.firstElementChild) ro.observe(sc.firstElementChild);
        window.addEventListener("resize", measure);
        return () => { ro.disconnect(); window.removeEventListener("resize", measure); };
    }, [ref]);
    return height;
}

const REVIEW: Record<string, { text: string; cls: string }> = {
    approved: { text: "Approved", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    pending: { text: "Waiting", cls: "bg-slate-50 text-slate-600 border-slate-200" },
    needs_recheck: { text: "Re-check", cls: "bg-violet-50 text-violet-700 border-violet-200" },
    changes_requested: { text: "Changes requested", cls: "bg-amber-50 text-amber-800 border-amber-200" },
    rejected: { text: "Rejected", cls: "bg-red-50 text-red-700 border-red-200" },
};
const chip = "text-[10px] px-1.5 py-0 h-5 font-normal";

const diffColor = (d: number) =>
    d <= 3 ? "bg-green-100 text-green-800 border-green-200"
        : d <= 6 ? "bg-yellow-100 text-yellow-800 border-yellow-200"
            : "bg-red-100 text-red-800 border-red-200";

/** "Zero Sums — Challenge" → "Zero Sums" */
const ladderName = (title: string) => title.split(" — ")[0] || title;

/** What a problem is within its ladder: "Step 2", "Challenge", or the full title when it does not follow the pattern */
const partName = (problem: Problem, root: Problem) => {
    const base = ladderName(root.title);
    return problem.title.startsWith(base + " — ") ? problem.title.slice(base.length + 3) : problem.title;
};

/** Problem text as safe HTML for MathPreview: escape tags, keep line breaks; MathJax still renders $…$. */
const textToHtml = (text: string) =>
    text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br/>");

/** The "Answer: …" first line of the first solution, if there is one */
const answerOf = (problem: Problem) => {
    const sols = [...(problem.solutions || [])].sort((a, b) => (a.sequenceOrder ?? 0) - (b.sequenceOrder ?? 0));
    for (const s of sols) {
        const m = (s.content || "").split("\n")[0].match(/^\s*\**\s*Answer\s*:\s*\**\s*(.+?)\s*\**\s*$/i);
        if (m) return m[1];
    }
    return null;
};

/** First paragraph of a text (ladder steps usually start with the same "Setup: …" paragraph) */
const firstParagraph = (text: string) => (text || "").split(/\n\s*\n/)[0].trim();

const flagged = (p: Problem) => p.autoStatus === "failed" || p.autoStatus === "warning";

export function LadderSplitView({ units, problems, onEdit, onDelete, codes, footer }: LadderSplitViewProps) {
    const boxRef = React.useRef<HTMLDivElement>(null);
    const height = useFillHeight(boxRef);
    const rightRef = React.useRef<HTMLElement>(null);
    // Steps below a problem in climbing order (link sequence order), depth first
    const stepsOf = React.useCallback((root: Problem): Problem[] => {
        const out: Problem[] = [];
        const seen = new Set([root.id]);
        const walk = (id: string) => {
            const kids = problems
                .filter((p) => p.parentProblemId === id && !seen.has(p.id))
                .sort((a, b) => (a.hierarchyInfo?.sequenceOrder ?? 999) - (b.hierarchyInfo?.sequenceOrder ?? 999)
                    || a.title.localeCompare(b.title));
            for (const k of kids) {
                seen.add(k.id);
                out.push(k);
                walk(k.id);
            }
        };
        walk(root.id);
        return out;
    }, [problems]);

    const [selectedId, setSelectedId] = React.useState<string | null>(null);
    const [showSetup, setShowSetup] = React.useState(false);
    // "Login page" picks changed here, before the list is loaded again (problems.show_on_login)
    const [loginPick, setLoginPick] = React.useState<Record<string, boolean>>({});
    const [loginPickError, setLoginPickError] = React.useState<string | null>(null);
    const toggleLoginPick = async (p: Problem) => {
        const show = !(loginPick[p.id] ?? p.showOnLogin === true);
        setLoginPickError(null);
        setLoginPick((m) => ({ ...m, [p.id]: show }));
        try {
            const res = await fetch(`/api/admin/problems/${encodeURIComponent(p.id)}/login-sample`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ show }),
            });
            if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || "Could not save");
        } catch (e) {
            setLoginPick((m) => ({ ...m, [p.id]: !show }));
            setLoginPickError(e instanceof Error ? e.message : "Could not save");
        }
    };
    const selected = units.find((u) => u.id === selectedId) ?? units[0] ?? null;

    const choose = (id: string) => {
        setSelectedId(id);
        setShowSetup(false);
        rightRef.current?.scrollTo({ top: 0 });
        // keep the chosen ladder in view in the left list
        requestAnimationFrame(() => document.getElementById(`ladder-item-${id}`)?.scrollIntoView({ block: "nearest" }));
    };
    // ↑ / ↓ on the left list moves between ladders
    const onListKey = (e: React.KeyboardEvent) => {
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        e.preventDefault();
        const i = units.findIndex((u) => u.id === selected?.id);
        const next = units[Math.min(units.length - 1, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1)))];
        if (next) {
            choose(next.id);
            requestAnimationFrame(() => document.getElementById(`ladder-item-${next.id}`)?.focus());
        }
    };

    if (!selected) return null;

    const steps = stepsOf(selected);
    // Students climb the steps first and finish with the Challenge
    const climb = steps.length > 0 ? [...steps, selected] : [selected];
    const approved = climb.filter((p) => p.reviewStatus === "approved").length;
    const hidden = climb.filter((p) => p.isHidden).length;
    const flags = climb.filter(flagged).length;

    return (
        <div ref={boxRef} className="flex flex-col gap-2" style={height ? { height } : undefined}>
        <div className="flex gap-4 flex-1 min-h-0">
            {/* Left: ladders and single problems on this page. Scrolls on its own. */}
            <nav className="w-[320px] shrink-0 border border-slate-200 rounded-lg overflow-y-auto overscroll-contain" aria-label="Ladders on this page" onKeyDown={onListKey}>
                <ul className="divide-y divide-slate-100">
                    {units.map((u) => {
                        const members = [u, ...stepsOf(u)];
                        const ds = members.map((m) => m.difficulty).filter((d) => typeof d === "number");
                        const ok = members.filter((m) => m.reviewStatus === "approved").length;
                        const hid = members.filter((m) => m.isHidden).length;
                        const fl = members.filter(flagged).length;
                        const active = u.id === selected.id;
                        return (
                            <li key={u.id}>
                                <button
                                    id={`ladder-item-${u.id}`}
                                    type="button"
                                    onClick={() => choose(u.id)}
                                    aria-current={active ? "true" : undefined}
                                    className={`w-full text-left px-3 py-2.5 border-l-2 transition-colors ${active
                                        ? "bg-slate-100 border-slate-900"
                                        : "border-transparent hover:bg-slate-50"}`}
                                >
                                    <div className="flex items-baseline justify-between gap-2">
                                        <span className="truncate text-sm font-medium text-slate-900" title={u.title}>
                                            {members.length > 1 ? ladderName(u.title) : u.title}
                                        </span>
                                        <span className="shrink-0 font-mono text-[10px] text-slate-400" title={`${problemCode(u.problemNo, u.id)} · field · origin and year · ladder number`}>{codes.get(u.id)?.ladder ?? problemCode(u.problemNo, u.id)}</span>
                                    </div>
                                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                                        <span>{members.length > 1 ? `${members.length} problems` : "Single problem"}</span>
                                        <span aria-hidden>·</span>
                                        <span>{ds.length > 1 ? `D${Math.min(...ds)}–${Math.max(...ds)}` : `D${u.difficulty}`}</span>
                                        <span aria-hidden>·</span>
                                        <span className={ok === members.length ? "text-emerald-700" : ""}>{ok}/{members.length} approved</span>
                                        {hid > 0 && <span className="text-slate-700">· {hid} hidden</span>}
                                        {fl > 0 && <span className="text-amber-700">· ⚠ {fl}</span>}
                                    </div>
                                    <div className="mt-0.5 text-[11px] text-slate-400">Added {shortDate(u.createdAt)}</div>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            </nav>

            {/* Right: the chosen ladder, step by step. Scrolls on its own. */}
            <section ref={rightRef} className="flex-1 min-w-0 border border-slate-200 rounded-lg overflow-y-auto overscroll-contain" aria-label="Chosen ladder">
                <header className="px-5 py-4 border-b border-slate-100 bg-white sticky top-0 z-10">
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                            <h3 className="text-lg font-semibold text-slate-900 truncate" title={selected.title}>
                                {steps.length > 0 ? ladderName(selected.title) : selected.title}
                            </h3>
                            <p className="text-xs text-slate-500">
                                <span className="font-mono text-slate-700" title="Field · origin and year · ladder number">{codes.get(selected.id)?.ladder ?? problemCode(selected.problemNo, selected.id)}</span>
                                {" · "}Added {shortDate(selected.createdAt)}
                                {selected.updatedAt && shortDate(selected.updatedAt) !== shortDate(selected.createdAt) ? ` · Updated ${shortDate(selected.updatedAt)}` : ""}
                            </p>
                            <p className="text-xs text-slate-500 truncate" title={selected.category || ""}>
                                {[steps.length > 0 ? `Ladder · ${climb.length} problems` : "Single problem", selected.source, selected.category]
                                    .filter(Boolean).join(" · ")}
                            </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                            {(() => {
                                const on = loginPick[selected.id] ?? selected.showOnLogin === true;
                                return (
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        aria-pressed={on}
                                        onClick={() => toggleLoginPick(selected)}
                                        className={on ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100" : ""}
                                        title="Show this problem at random on the login page. Problems with LaTeX ($…$) or pictures, or longer than 600 characters, are skipped there."
                                    >
                                        {on ? "✓ On login page" : "Login page"}
                                    </Button>
                                );
                            })()}
                            <Button asChild variant="outline" size="sm">
                                <Link href={`/admin/reviews/${climb[0].id}`}>Review from {steps.length > 0 ? "Step 1" : "here"}</Link>
                            </Button>
                        </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1">
                        <Badge variant="outline" className={`${chip} ${approved === climb.length ? REVIEW.approved.cls : REVIEW.pending.cls}`}>
                            Approved {approved}/{climb.length}
                        </Badge>
                        {hidden > 0 && <Badge variant="outline" className={`${chip} bg-slate-200 text-slate-700 border-slate-300`}>{hidden} hidden</Badge>}
                        {flags > 0 && <Badge variant="outline" className={`${chip} bg-amber-50 text-amber-800 border-amber-200`}>⚠ {flags} flagged</Badge>}
                        {loginPickError && <span className="text-xs text-red-600" role="alert">{loginPickError}</span>}
                    </div>
                </header>

                <ol className="divide-y divide-slate-100">
                    {climb.map((p, i) => {
                        const r = REVIEW[p.reviewStatus ?? "pending"] ?? REVIEW.pending;
                        const answer = answerOf(p);
                        // A step that repeats the first step's setup paragraph shows only what is new
                        const setup = firstParagraph(climb[0].content);
                        const sameSetup = i > 0 && !showSetup && setup.length > 40 && firstParagraph(p.content) === setup;
                        const body = sameSetup ? (p.content || "").slice((p.content || "").indexOf(setup) + setup.length).trim() : (p.content || "");
                        return (
                            <li key={p.id} className="px-5 py-4">
                                <div className="flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <span className="shrink-0 w-6 h-6 rounded-full bg-slate-100 text-slate-600 text-xs flex items-center justify-center tabular-nums" aria-hidden>
                                            {i + 1}
                                        </span>
                                        <span className="font-medium text-slate-900 truncate" title={p.title}>{partName(p, selected)}</span>
                                        <Badge className={`text-xs ${diffColor(p.difficulty)} border shrink-0`}>D{p.difficulty}</Badge>
                                        <Badge variant="outline" className={`${chip} ${r.cls} shrink-0`}>{r.text}</Badge>
                                        {flagged(p) && <Badge variant="outline" className={`${chip} bg-amber-50 text-amber-800 border-amber-200 shrink-0`}>⚠ {p.autoStatus}</Badge>}
                                        {p.isHidden && <Badge variant="outline" className={`${chip} bg-slate-200 text-slate-700 border-slate-300 shrink-0`}>Hidden</Badge>}
                                        <span className="shrink-0 font-mono text-[10px] text-slate-400" title={`${problemCode(p.problemNo, p.id)} · added ${shortDate(p.createdAt)} · 00 = main problem, 01… = steps`}>{codes.get(p.id)?.code ?? problemCode(p.problemNo, p.id)}</span>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                        <Button variant="ghost" size="sm" onClick={() => onEdit(p)}>Edit</Button>
                                        {p.reviewStatus !== "approved" && (
                                            <Button asChild variant="ghost" size="sm" className="text-green-600 hover:text-green-800 hover:bg-green-50">
                                                <Link href={`/admin/reviews/${p.id}`}>Review</Link>
                                            </Button>
                                        )}
                                        <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-800 hover:bg-red-50" onClick={() => onDelete(p.id)}>
                                            Delete
                                        </Button>
                                    </div>
                                </div>
                                <div className="mt-2 pl-8 text-sm">
                                    {sameSetup && (
                                        <button type="button" onClick={() => setShowSetup(true)} className="mb-1 text-xs text-slate-500 underline-offset-2 hover:underline">
                                            Same setup as {partName(climb[0], selected)} (show)
                                        </button>
                                    )}
                                    <MathPreview html={textToHtml(body)} className="text-slate-800 leading-relaxed" />
                                    <div className="mt-2 text-xs text-slate-500">
                                        Answer: {answer ? <span className="font-medium text-slate-800">{answer}</span> : <span>none stored</span>}
                                    </div>
                                </div>
                            </li>
                        );
                    })}
                </ol>
            </section>
        </div>
        {footer}
        </div>
    );
}
