"use client";

// Page bar shared by the admin lists (Problems, Reviews): range shown, page size, first/prev/numbered/next/last
// pages and "Go to" a page number.
import React from "react";

export const PAGE_SIZES = [10, 20, 50, 100];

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

export function Pagination({ currentPage, pageSize, totalCount, totalPages, disabled = false, onPageChange, onPageSizeChange, itemLabel = "items", hint, id = "page" }: {
    currentPage: number; pageSize: number; totalCount: number; totalPages: number; disabled?: boolean;
    onPageChange: (page: number) => void; onPageSizeChange: (size: number) => void;
    /** What is counted, e.g. "problems" or "ladders and single problems" */
    itemLabel?: string;
    /** Tooltip on the bar */
    hint?: string;
    /** Prefix for element ids, so two bars on one page do not clash */
    id?: string;
}) {
    const last = Math.max(1, totalPages);
    const [jump, setJump] = React.useState("");
    const go = (page: number) => {
        const p = Math.min(last, Math.max(1, Math.floor(page)));
        if (p !== currentPage) onPageChange(p);
    };
    const pageButton = "h-8 min-w-8 px-2 rounded-md border text-sm tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 disabled:opacity-40 disabled:pointer-events-none";

    return (
        <nav aria-label="Pages" title={hint} className="flex flex-wrap items-center justify-between gap-3 p-4 border-t bg-slate-50">
            <div className="flex items-center gap-3 text-sm text-slate-500">
                <span>
                    Showing {totalCount === 0 ? 0 : ((currentPage - 1) * pageSize) + 1}–{Math.min(currentPage * pageSize, totalCount)} of {totalCount.toLocaleString()} {itemLabel}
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
            {/* Page buttons and "Go to" only when there is more than one page (UX audit 2026-12-25, L4) */}
            {last > 1 && (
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
                    <label htmlFor={`${id}-jump`}>Go to</label>
                    <input
                        id={`${id}-jump`}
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
            )}
        </nav>
    );
}
