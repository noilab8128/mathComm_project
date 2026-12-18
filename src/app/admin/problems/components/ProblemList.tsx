/* eslint-disable */
// @ts-nocheck
import React from "react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Problem } from "../types";
import { getDifficultyLabel } from "@/lib/supabase";
import { LearningPathView } from "./LearningPathView";
import { LadderSplitView } from "./LadderSplitView";

interface ProblemListProps {
    problems: Problem[];
    viewMode: "ladders" | "list" | "grid" | "learning-path";
    selectedProblem: Problem | null;
    expandedProblems: Set<string>;
    draggedProblemId: string | null;
    dropTargetId: string | null;
    linkEditMode: boolean;
    linkEditSourceId: string | null;
    linkEditSourcePosition: { x: number, y: number } | null;
    mousePosition: { x: number, y: number } | null;
    currentPage: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
    isLoadingFromDb: boolean;
    selectedProblemIds: Set<string>;
    onSelectProblem: (problem: Problem) => void;
    onDeleteProblem: (id: string) => void;
    onToggleExpanded: (id: string) => void;
    /** Set which ladders are open (Expand all / Collapse all) */
    onSetExpanded?: (ids: string[]) => void;
    onPageChange: (page: number) => void;
    onPageSizeChange: (size: number) => void;
    onDragStart: (e: React.DragEvent, problemId: string) => void;
    onDragEnd: (e: React.DragEvent) => void;
    onDragOver: (e: React.DragEvent, problemId: string) => void;
    onDragLeave: (e: React.DragEvent, problemId: string) => void;
    onDrop: (e: React.DragEvent, targetProblemId: string) => void;
    onStartLinkEdit: (e: React.MouseEvent, problemId: string) => void;
    onCancelLinkEdit: () => void;
    onChangeLinkParent: (newParentId: string) => void;
    onMouseMove: (e: React.MouseEvent) => void;
    toggleProblemSelection: (id: string) => void;
    selectAllProblems: (ids: string[]) => void;
    clearSelection: () => void;
    sortBy: "newest" | "oldest" | "difficulty_asc" | "difficulty_desc";
    onSortChange: (sort: "newest" | "oldest" | "difficulty_asc" | "difficulty_desc") => void;
}

export function ProblemList({
    problems,
    viewMode,
    selectedProblem,
    expandedProblems,
    draggedProblemId,
    dropTargetId,
    linkEditMode,
    linkEditSourceId,
    linkEditSourcePosition,
    mousePosition,
    currentPage,
    pageSize,
    totalCount,
    totalPages,
    isLoadingFromDb,
    onSelectProblem,
    onDeleteProblem,
    onToggleExpanded,
    onSetExpanded,
    onPageChange,
    onPageSizeChange,
    onDragStart,
    onDragEnd,
    onDragOver,
    onDragLeave,
    onDrop,
    onStartLinkEdit,
    onCancelLinkEdit,
    onChangeLinkParent,
    onMouseMove,
    selectedProblemIds,
    toggleProblemSelection,
    selectAllProblems,
    clearSelection,
    sortBy,
    onSortChange,
}: ProblemListProps) {

    // Top-level rows. A problem is shown at the top when it has no parent, when its parent is not loaded
    // (another page or filtered out), or when its parent chain loops back to it (bad links: it must stay
    // visible so the link can be removed). Before this, such problems disappeared from the list.
    const byId = new Map(problems.map(p => [p.id, p]));
    const inLoop = (problem: Problem) => {
        const seen = new Set<string>();
        let cur = problem;
        while (cur.parentProblemId && byId.has(cur.parentProblemId)) {
            if (cur.parentProblemId === problem.id) return true;
            if (seen.has(cur.id)) return false; // a loop above this problem, not through it
            seen.add(cur.id);
            cur = byId.get(cur.parentProblemId);
        }
        return false;
    };
    const isTopLevel = (problem: Problem) =>
        !problem.parentProblemId || !byId.has(problem.parentProblemId) || inLoop(problem);
    const topLevel = problems.filter(isTopLevel);
    // Every problem linked below `id` (a ladder's steps), without repeats
    const descendants = (id: string): Problem[] => {
        const out: Problem[] = [];
        const seen = new Set([id]);
        const stack = [id];
        while (stack.length) {
            const cur = stack.pop();
            for (const p of problems) {
                if (p.parentProblemId === cur && !seen.has(p.id)) { seen.add(p.id); out.push(p); stack.push(p.id); }
            }
        }
        return out;
    };

    const getDifficultyColor = (diff: number) => {
        if (diff <= 3) return "bg-green-100 text-green-800 border-green-200";
        if (diff <= 6) return "bg-yellow-100 text-yellow-800 border-yellow-200";
        return "bg-red-100 text-red-800 border-red-200";
    };

    return (
        <div className="w-full">
            <Card className="bg-white rounded-lg shadow-sm border border-slate-200">
                <CardContent className="p-0">
                    {/* No fixed-height inner scroll box: the list grows with the page, so there is only one scrollbar. */}
                    <div>
                        <div className={viewMode === "learning-path" ? "p-6" : "space-y-2 p-4"}>
                            {topLevel.length === 0 ? (
                                <div className="text-center text-slate-500 py-8">
                                    <p className="text-sm">No problems found</p>
                                </div>
                            ) : viewMode === "ladders" ? (
                                <LadderSplitView
                                    units={topLevel}
                                    problems={problems}
                                    onEdit={onSelectProblem}
                                    onDelete={onDeleteProblem}
                                />
                            ) : viewMode === "learning-path" ? (
                                /* Learning Path View - React Flow */
                                <LearningPathView
                                    problems={problems}
                                    selectedProblem={selectedProblem}
                                    onSelectProblem={onSelectProblem}
                                    onChangeLinkParent={onChangeLinkParent}
                                />
                            ) : (
                                /* Table View */
                                <div>
                                    {selectedProblemIds.size > 0 && (
                                        <div className="bg-slate-50 p-2 mb-2 rounded-md flex items-center justify-between border border-slate-200">
                                            <span className="text-sm text-slate-900 font-medium px-2">
                                                {selectedProblemIds.size} problems selected
                                            </span>
                                            <div className="flex gap-2">
                                                <Button
                                                    variant="destructive"
                                                    size="sm"
                                                    onClick={() => {
                                                        if (confirm(`Are you sure you want to delete ${selectedProblemIds.size} problems?`)) {
                                                            selectedProblemIds.forEach(id => onDeleteProblem(id));
                                                            clearSelection();
                                                        }
                                                    }}
                                                >
                                                    Delete Selected
                                                </Button>
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={clearSelection}
                                                >
                                                    Cancel
                                                </Button>
                                            </div>
                                        </div>
                                    )}
                                    {onSetExpanded && topLevel.some(p => descendants(p.id).length > 0) && (
                                        <div className="flex items-center justify-end gap-1 mb-2">
                                            <Button variant="ghost" size="sm" className="text-xs text-slate-600"
                                                onClick={() => onSetExpanded(topLevel.filter(p => descendants(p.id).length > 0).map(p => p.id))}>
                                                Expand all
                                            </Button>
                                            <Button variant="ghost" size="sm" className="text-xs text-slate-600" onClick={() => onSetExpanded([])}>
                                                Collapse all
                                            </Button>
                                        </div>
                                    )}
                                    {/* Fixed column widths: the problem column gets the rest of the width and long titles are
                                        cut with "…" (full title on hover), so every row stays one or two lines high. */}
                                    <Table className="table-fixed">
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead className="w-[44px]">
                                                    <input
                                                        type="checkbox"
                                                        aria-label="Select all problems on this page"
                                                        onChange={(e) => {
                                                            if (e.target.checked) {
                                                                selectAllProblems(problems.map(p => p.id));
                                                            } else {
                                                                clearSelection();
                                                            }
                                                        }}
                                                        checked={problems.length > 0 && problems.every(p => selectedProblemIds.has(p.id))}
                                                        className="rounded border-slate-300 text-slate-700 focus:ring-slate-400"
                                                    />
                                                </TableHead>
                                                <TableHead>Problem</TableHead>
                                                <TableHead className="w-[220px]">Review</TableHead>
                                                <TableHead
                                                    className="w-[96px] cursor-pointer hover:bg-slate-100 transition-colors"
                                                    onClick={() => {
                                                        if (sortBy === 'difficulty_asc') onSortChange('difficulty_desc');
                                                        else onSortChange('difficulty_asc');
                                                    }}
                                                >
                                                    Difficulty {sortBy === 'difficulty_asc' ? '↑' : sortBy === 'difficulty_desc' ? '↓' : ''}
                                                </TableHead>
                                                <TableHead
                                                    className="w-[108px] cursor-pointer hover:bg-slate-100 transition-colors"
                                                    onClick={() => {
                                                        if (sortBy === 'newest') onSortChange('oldest');
                                                        else onSortChange('newest');
                                                    }}
                                                >
                                                    Created {sortBy === 'newest' ? '↓' : sortBy === 'oldest' ? '↑' : ''}
                                                </TableHead>
                                                <TableHead className="w-[140px] text-right">Actions</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {(() => {
                                                const renderProblemRow = (problem: Problem, depth: number = 0, path: Set<string> = new Set(), root: Problem = problem): React.ReactNode[] => {
                                                    // `path` holds the rows above this one, so looped links cannot recurse forever.
                                                    const childPath = new Set(path).add(problem.id);
                                                    const childProblems = problems.filter(p =>
                                                        p.parentProblemId === problem.id && !childPath.has(p.id) && !isTopLevel(p));

                                                    // Ladder order: Step 1, Step 2, ... (the link's sequence order), as students climb
                                                    childProblems.sort((a, b) =>
                                                        (a.hierarchyInfo?.sequenceOrder ?? 999) - (b.hierarchyInfo?.sequenceOrder ?? 999)
                                                        || a.title.localeCompare(b.title));

                                                    const relatedCount = problem.linkedProblems
                                                        ? problems.filter(p => problem.linkedProblems?.includes(p.id) && p.parentProblemId !== problem.id).length
                                                        : 0;
                                                    const isSelected = selectedProblemIds.has(problem.id);
                                                    const isExpanded = expandedProblems.has(problem.id);
                                                    const hasChildren = childProblems.length > 0;
                                                    const isLadder = depth === 0 && hasChildren;
                                                    const members = isLadder ? [problem, ...descendants(problem.id)] : [problem];
                                                    const diffs = members.map(m => m.difficulty).filter(d => typeof d === "number");

                                                    // A step shows only what differs from its ladder ("Step 2"); the full title is on hover.
                                                    const label = depth > 0 ? shortTitle(problem.title, root.title) : problem.title;
                                                    const sameAsLadder = depth > 0 && problem.source === root.source && problem.category === root.category;
                                                    const meta = [
                                                        isLadder ? `Ladder · ${members.length} problems` : null,
                                                        sameAsLadder ? null : problem.source,
                                                        sameAsLadder ? null : lastCategory(problem.category),
                                                        relatedCount > 0 ? `${relatedCount} related` : null,
                                                    ].filter(Boolean).join(" · ");

                                                    const rows: React.ReactNode[] = [
                                                        <TableRow
                                                            key={problem.id}
                                                            // Drag a row onto another row to link them: the dragged problem becomes the
                                                            // parent and the row it is dropped on the child (CreateLinkDialog in page.tsx).
                                                            draggable
                                                            onDragStart={(e) => { e.stopPropagation(); onDragStart(e, problem.id); }}
                                                            onDragEnd={onDragEnd}
                                                            onDragOver={(e) => { e.stopPropagation(); onDragOver(e, problem.id); }}
                                                            onDragLeave={(e) => onDragLeave(e, problem.id)}
                                                            onDrop={(e) => { e.stopPropagation(); onDrop(e, problem.id); }}
                                                            className={`cursor-pointer ${isSelected ? "bg-slate-100" : depth > 0 ? "bg-slate-50/70" : ""} hover:bg-slate-100 ${
                                                                dropTargetId === problem.id && draggedProblemId !== problem.id
                                                                    ? "outline-2 outline-dashed outline-green-500 bg-green-50"
                                                                    : ""
                                                            }`}
                                                            onClick={() => onSelectProblem(problem)}
                                                        >
                                                            <TableCell onClick={(e) => e.stopPropagation()} className="py-2">
                                                                <input
                                                                    type="checkbox"
                                                                    aria-label={`Select ${problem.title}`}
                                                                    checked={isSelected}
                                                                    onChange={() => toggleProblemSelection(problem.id)}
                                                                    className="rounded border-slate-300 text-slate-700 focus:ring-slate-400"
                                                                />
                                                            </TableCell>
                                                            <TableCell className="py-2">
                                                                <div className="flex items-center gap-2 min-w-0" style={{ paddingLeft: `${depth * 24}px` }}>
                                                                    {hasChildren ? (
                                                                        <button
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                onToggleExpanded(problem.id);
                                                                            }}
                                                                            aria-expanded={isExpanded}
                                                                            aria-label={isExpanded ? "Hide the ladder's steps" : "Show the ladder's steps"}
                                                                            className="shrink-0 p-1 hover:bg-slate-200 rounded text-slate-500 w-6 h-6 flex items-center justify-center"
                                                                        >
                                                                            {isExpanded ? '▼' : '▶'}
                                                                        </button>
                                                                    ) : depth === 0 ? <span className="shrink-0 w-6" /> : (
                                                                        <span className="shrink-0 w-6 text-center text-slate-400" aria-hidden>↳</span>
                                                                    )}
                                                                    <div className="min-w-0 flex-1">
                                                                        <div className={`truncate ${depth > 0 ? "text-slate-700" : "font-medium text-slate-900"}`} title={problem.title}>
                                                                            {label}
                                                                        </div>
                                                                        {meta && (
                                                                            <div className="truncate text-xs text-slate-500" title={[problem.source, problem.category].filter(Boolean).join(" · ")}>
                                                                                {meta}
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </TableCell>
                                                            <TableCell className="py-2">
                                                                <div className="flex flex-wrap items-center gap-1">
                                                                    {isLadder ? <LadderSummary members={members} /> : <ReviewBadge problem={problem} />}
                                                                    {problem.isHidden && !isLadder && (
                                                                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5 font-normal bg-slate-200 text-slate-700 border-slate-300" title="Students cannot see this problem until it is approved on the Reviews page.">
                                                                            Hidden
                                                                        </Badge>
                                                                    )}
                                                                    {inLoop(problem) && (
                                                                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5 font-normal bg-red-100 text-red-700 border-red-200" title="This problem's parent links form a loop. Remove one link in Manage Links.">
                                                                            Link loop
                                                                        </Badge>
                                                                    )}
                                                                    {problem.isGenerated && (
                                                                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5 font-normal bg-slate-100 text-slate-600 border-slate-200" title="Written by AI. The review state is the first badge.">
                                                                            AI-made
                                                                        </Badge>
                                                                    )}
                                                                </div>
                                                            </TableCell>
                                                            <TableCell className="py-2">
                                                                {isLadder && diffs.length > 1 ? (
                                                                    <Badge className={`text-xs whitespace-nowrap ${getDifficultyColor(Math.max(...diffs))} border`} title={`Steps D${Math.min(...diffs)} to D${Math.max(...diffs)}; this problem D${problem.difficulty}`}>
                                                                        D{Math.min(...diffs)}–{Math.max(...diffs)}
                                                                    </Badge>
                                                                ) : (
                                                                    <Badge className={`text-xs ${getDifficultyColor(problem.difficulty)} border`}>
                                                                        D{problem.difficulty}
                                                                    </Badge>
                                                                )}
                                                            </TableCell>
                                                            <TableCell className="py-2 text-slate-500 text-xs whitespace-nowrap">
                                                                {new Date(problem.createdAt).toLocaleDateString()}
                                                            </TableCell>
                                                            <TableCell className="py-2 text-right">
                                                                <div className="flex items-center justify-end gap-1 whitespace-nowrap">
                                                                {/* Approval goes through the review workflow (reviews, history, required approvals).
                                                                    Shown for every problem not yet approved, Challenge and steps alike. */}
                                                                {(problem.isHidden || problem.reviewStatus !== "approved") && (
                                                                    <Button
                                                                        asChild
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        className="text-green-600 hover:text-green-800 hover:bg-green-50"
                                                                    >
                                                                        <Link href={`/admin/reviews/${problem.id}`} onClick={(e) => e.stopPropagation()}>
                                                                            Review
                                                                        </Link>
                                                                    </Button>
                                                                )}
                                                                <Button
                                                                    variant="ghost"
                                                                    size="sm"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        onDeleteProblem(problem.id);
                                                                    }}
                                                                    className="text-red-600 hover:text-red-800 hover:bg-red-50"
                                                                >
                                                                    Delete
                                                                </Button>
                                                                </div>
                                                            </TableCell>
                                                        </TableRow>
                                                    ];

                                                    if (isExpanded && hasChildren) {
                                                        childProblems.forEach(child => {
                                                            rows.push(...renderProblemRow(child, depth + 1, childPath, root));
                                                        });
                                                    }

                                                    return rows;
                                                };

                                                // Only render root problems at the top level
                                                return topLevel.map(root => renderProblemRow(root));
                                            })()}
                                        </TableBody>
                                    </Table>
                                </div>
                            )}
                        </div>
                    </div>

                    <Pagination
                        currentPage={currentPage}
                        pageSize={pageSize}
                        totalCount={totalCount}
                        totalPages={totalPages}
                        disabled={isLoadingFromDb}
                        onPageChange={onPageChange}
                        onPageSizeChange={onPageSizeChange}
                    />
                </CardContent>
            </Card>
        </div>
    );
}

const PAGE_SIZES = [10, 20, 50, 100];

/** Page numbers to show: first, last, and two around the current page, with gaps ("…") between. */
function pageList(current: number, total: number): (number | "gap")[] {
    const pages = new Set([1, total, current - 2, current - 1, current, current + 1, current + 2]);
    const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
    const out: (number | "gap")[] = [];
    sorted.forEach((p, i) => {
        if (i > 0 && p - sorted[i - 1] === 2) out.push(p - 1); // a gap of one page: show that page, not "…"
        else if (i > 0 && p - sorted[i - 1] > 2) out.push("gap");
        out.push(p);
    });
    return out;
}

function Pagination({ currentPage, pageSize, totalCount, totalPages, disabled, onPageChange, onPageSizeChange }: {
    currentPage: number; pageSize: number; totalCount: number; totalPages: number; disabled: boolean;
    onPageChange: (page: number) => void; onPageSizeChange: (size: number) => void;
}) {
    const last = Math.max(1, totalPages);
    const [jump, setJump] = React.useState("");
    const go = (page: number) => {
        const p = Math.min(last, Math.max(1, Math.floor(page)));
        if (p !== currentPage) onPageChange(p);
    };
    const pageButton = "h-8 min-w-8 px-2 rounded-md border text-sm tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 disabled:opacity-40 disabled:pointer-events-none";

    return (
        <nav aria-label="Problem list pages" title="A page counts ladders (with all their problems) and single problems" className="flex flex-wrap items-center justify-between gap-3 p-4 border-t bg-slate-50">
            <div className="flex items-center gap-3 text-sm text-slate-500">
                <span>
                    Showing {totalCount === 0 ? 0 : ((currentPage - 1) * pageSize) + 1}–{Math.min(currentPage * pageSize, totalCount)} of {totalCount.toLocaleString()} ladders and single problems
                </span>
                <label className="flex items-center gap-1.5">
                    <span>Per page</span>
                    <select
                        value={pageSize}
                        onChange={(e) => onPageSizeChange(Number(e.target.value))}
                        disabled={disabled}
                        className="h-8 rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                    >
                        {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                </label>
            </div>
            <div className="flex flex-wrap items-center gap-1">
                <button type="button" className={`${pageButton} border-slate-200 bg-white text-slate-700 hover:bg-slate-100`} onClick={() => go(1)} disabled={disabled || currentPage === 1} aria-label="First page">«</button>
                <button type="button" className={`${pageButton} border-slate-200 bg-white text-slate-700 hover:bg-slate-100`} onClick={() => go(currentPage - 1)} disabled={disabled || currentPage === 1} aria-label="Previous page">‹</button>
                {pageList(currentPage, last).map((p, i) => p === "gap" ? (
                    <span key={`gap-${i}`} className="px-1 text-slate-400" aria-hidden="true">…</span>
                ) : (
                    <button
                        key={p}
                        type="button"
                        onClick={() => go(p)}
                        disabled={disabled}
                        aria-current={p === currentPage ? "page" : undefined}
                        aria-label={`Page ${p}`}
                        className={`${pageButton} ${p === currentPage ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"}`}
                    >
                        {p}
                    </button>
                ))}
                <button type="button" className={`${pageButton} border-slate-200 bg-white text-slate-700 hover:bg-slate-100`} onClick={() => go(currentPage + 1)} disabled={disabled || currentPage >= last} aria-label="Next page">›</button>
                <button type="button" className={`${pageButton} border-slate-200 bg-white text-slate-700 hover:bg-slate-100`} onClick={() => go(last)} disabled={disabled || currentPage >= last} aria-label="Last page">»</button>
                <form
                    className="ml-2 flex items-center gap-1.5 text-sm text-slate-500"
                    onSubmit={(e) => { e.preventDefault(); if (jump) go(Number(jump)); setJump(""); }}
                >
                    <label htmlFor="problem-page-jump">Go to</label>
                    <input
                        id="problem-page-jump"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={last}
                        value={jump}
                        onChange={(e) => setJump(e.target.value)}
                        placeholder={`1–${last}`}
                        className="h-8 w-20 rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-700 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                    />
                    <button type="submit" disabled={disabled || !jump} className={`${pageButton} border-slate-200 bg-white text-slate-700 hover:bg-slate-100`}>Go</button>
                </form>
            </div>
        </nav>
    );
}

const REVIEW_LABEL: Record<string, { text: string; cls: string }> = {
    approved: { text: "Approved", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    pending: { text: "Waiting", cls: "bg-slate-50 text-slate-600 border-slate-200" },
    needs_recheck: { text: "Re-check", cls: "bg-violet-50 text-violet-700 border-violet-200" },
    changes_requested: { text: "Changes requested", cls: "bg-amber-50 text-amber-800 border-amber-200" },
    rejected: { text: "Rejected", cls: "bg-red-50 text-red-700 border-red-200" },
};

/** Review state of one problem: approved / waiting / ..., plus a mark when an automatic check flagged it. */
function ReviewBadge({ problem }: { problem: Problem }) {
    const r = REVIEW_LABEL[problem.reviewStatus ?? "pending"] ?? REVIEW_LABEL.pending;
    const flagged = problem.autoStatus === "failed" || problem.autoStatus === "warning";
    return (
        <>
            <Badge variant="outline" className={`text-[10px] px-1.5 py-0 h-5 font-normal ${r.cls}`}>{r.text}</Badge>
            {flagged && (
                <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5 font-normal bg-amber-50 text-amber-800 border-amber-200" title={`Automatic check: ${problem.autoStatus}`}>
                    ⚠ {problem.autoStatus}
                </Badge>
            )}
        </>
    );
}

/** Review state of a whole ladder: approvals, hidden and flagged problems. Size and difficulty range are in
 *  the problem and difficulty columns. */
function LadderSummary({ members }: { members: Problem[] }) {
    const approved = members.filter((m) => m.reviewStatus === "approved").length;
    const hidden = members.filter((m) => m.isHidden).length;
    const flagged = members.filter((m) => m.autoStatus === "failed" || m.autoStatus === "warning").length;
    const chip = "text-[10px] px-1.5 py-0 h-5 font-normal";
    return (
        <>
            <Badge variant="outline" className={`${chip} ${approved === members.length ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-slate-50 text-slate-600 border-slate-200"}`}>
                Approved {approved}/{members.length}
            </Badge>
            {hidden > 0 && <Badge variant="outline" className={`${chip} bg-slate-200 text-slate-700 border-slate-300`}>{hidden} hidden</Badge>}
            {flagged > 0 && <Badge variant="outline" className={`${chip} bg-amber-50 text-amber-800 border-amber-200`}>⚠ {flagged} flagged</Badge>}
        </>
    );
}

/** A step's title without its ladder's name: "Zero Sums — Step 2" under "Zero Sums — Challenge" shows "Step 2". */
function shortTitle(title: string, ladderTitle: string) {
    const base = ladderTitle.split(" — ")[0];
    return base && title.startsWith(base + " — ") ? title.slice(base.length + 3) : title;
}

/** The most specific part of a category path: "Algebra > Elementary Algebra > Sequences" shows "Sequences". */
function lastCategory(category?: string | null) {
    const parts = (category || "").split(">").map((x) => x.trim()).filter(Boolean);
    return parts[parts.length - 1] || null;
}
