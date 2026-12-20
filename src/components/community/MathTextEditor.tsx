"use client";
// Text box for Community posts and comments (2026-12-19). Plain writing by default; math only when wanted:
//   - "∑ LaTeX" opens a small window with symbol buttons, a LaTeX box and a live preview; "Insert" puts $…$ at the cursor.
//     The guide from the problem window ("How to write LaTeX", LatexHelp) is inside that window (2026-12-20).
//     The window is a centred pop-up (shared Dialog) since 2026-12-20: hanging under the box, its bottom was cut off.
//   - "Preview" shows the text the way it will be shown (same safe HTML and MathJax as the problems)

import React, { useRef, useState } from "react";
import { Sigma, Eye, Pencil } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import MathPreview from "@/components/MathPreview";
import LatexHelp from "@/components/LatexHelp";
import { mathTextToHtml } from "@/lib/communityShared";

const SYMBOLS: { label: string; tex: string; cursor?: number }[] = [
    { label: "a/b", tex: "\\frac{}{}", cursor: 6 },
    { label: "√", tex: "\\sqrt{}", cursor: 6 },
    { label: "xⁿ", tex: "^{}", cursor: 2 },
    { label: "xₙ", tex: "_{}", cursor: 2 },
    { label: "∑", tex: "\\sum_{i=1}^{n} " },
    { label: "∏", tex: "\\prod_{i=1}^{n} " },
    { label: "∫", tex: "\\int_{a}^{b} " },
    { label: "lim", tex: "\\lim_{x \\to \\infty} " },
    { label: "≤", tex: "\\le " },
    { label: "≥", tex: "\\ge " },
    { label: "≠", tex: "\\ne " },
    { label: "≡", tex: "\\equiv " },
    { label: "·", tex: "\\cdot " },
    { label: "×", tex: "\\times " },
    { label: "…", tex: "\\dots " },
    { label: "∞", tex: "\\infty " },
    { label: "π", tex: "\\pi " },
    { label: "θ", tex: "\\theta " },
    { label: "⌊x⌋", tex: "\\lfloor  \\rfloor", cursor: 8 },
    { label: "(n k)", tex: "\\binom{}{}", cursor: 7 },
    { label: "|x|", tex: "\\left|  \\right|", cursor: 7 },
    { label: "mod", tex: "\\pmod{}", cursor: 6 },
    { label: "∈", tex: "\\in " },
    { label: "→", tex: "\\to " },
];

function MathInsertWindow({ onInsert, onInsertExample, onClose }: { onInsert: (text: string) => void; onInsertExample: (text: string) => void; onClose: () => void }) {
    const [tex, setTex] = useState("");
    const [display, setDisplay] = useState(false);
    const boxRef = useRef<HTMLTextAreaElement>(null);

    const put = (s: { tex: string; cursor?: number }) => {
        const el = boxRef.current;
        const start = el?.selectionStart ?? tex.length;
        const end = el?.selectionEnd ?? tex.length;
        const next = tex.slice(0, start) + s.tex + tex.slice(end);
        setTex(next);
        const pos = start + (s.cursor ?? s.tex.length);
        requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(pos, pos); });
    };
    const wrapped = tex.trim() ? (display ? `$$${tex.trim()}$$` : `$${tex.trim()}$`) : "";

    return (
        <>
            <div className="mb-1 pr-8">
                <DialogTitle className="text-sm font-medium text-slate-900">Insert LaTeX</DialogTitle>
                <DialogDescription className="text-xs text-slate-500">Build a formula, check the preview, then Insert puts it at the cursor.</DialogDescription>
            </div>
            <div className="mb-2 flex flex-wrap gap-1">
                {SYMBOLS.map((s) => (
                    <button key={s.label} type="button" onClick={() => put(s)} title={s.tex.trim()}
                        className="min-w-9 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[13px] text-slate-800 hover:bg-slate-100">{s.label}</button>
                ))}
            </div>
            <textarea ref={boxRef} value={tex} onChange={(e) => setTex(e.target.value)} rows={2} autoFocus
                placeholder="LaTeX, e.g. \frac{a+b}{2} \ge \sqrt{ab}"
                className="w-full resize-y rounded-md border border-slate-200 p-2 font-mono text-[13px] outline-none focus:border-slate-400" />
            <div className="mt-2 min-h-10 rounded-md border border-dashed border-slate-200 bg-slate-50 px-3 py-2 text-[15px]">
                {wrapped ? <MathPreview html={mathTextToHtml(wrapped)} /> : <span className="text-xs text-slate-400">The formula shows here as you type.</span>}
            </div>
            <div className="mt-2 flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs text-slate-600">
                    <input type="checkbox" checked={display} onChange={(e) => setDisplay(e.target.checked)} /> On its own line
                </label>
                <button type="button" disabled={!wrapped} onClick={() => { onInsert(wrapped); onClose(); }}
                    className="rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white disabled:opacity-40">Insert</button>
            </div>
            <div className="mt-3 border-t border-slate-100 pt-2">
                <LatexHelp answerNote={false} onInsert={(example) => { onInsertExample(example); onClose(); }} />
            </div>
        </>
    );
}

export default function MathTextEditor({ value, onChange, placeholder, rows = 8, maxLength, id, label }: {
    value: string;
    onChange: (v: string) => void;
    placeholder?: string;
    rows?: number;
    maxLength?: number;
    /** Comments: a smaller box */
    compact?: boolean;
    id?: string;
    label?: string;
}) {
    const [mode, setMode] = useState<"write" | "preview">("write");
    const [mathOpen, setMathOpen] = useState(false);
    const areaRef = useRef<HTMLTextAreaElement>(null);

    const insertAtCursor = (text: string) => {
        const el = areaRef.current;
        const start = el?.selectionStart ?? value.length;
        const end = el?.selectionEnd ?? value.length;
        const next = value.slice(0, start) + text + value.slice(end);
        onChange(maxLength ? next.slice(0, maxLength) : next);
        setMode("write");
        requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(start + text.length, start + text.length); });
    };

    const tab = (m: "write" | "preview", icon: React.ReactNode, text: string) => (
        <button type="button" onClick={() => setMode(m)} aria-pressed={mode === m}
            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs ${mode === m ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-900"}`}>
            {icon}{text}
        </button>
    );

    return (
        <div className="space-y-1.5">
            <div className="relative rounded-md border border-slate-200 bg-white focus-within:border-slate-400">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-2 py-1">
                    <div className="flex items-center gap-1">
                        {tab("write", <Pencil className="h-3 w-3" />, "Write")}
                        {tab("preview", <Eye className="h-3 w-3" />, "Preview")}
                    </div>
                    <div className="flex items-center gap-2">
                        {maxLength && <span className="text-[11px] text-slate-400">{value.length}/{maxLength}</span>}
                        <button type="button" onClick={() => setMathOpen((o) => !o)} aria-expanded={mathOpen}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 hover:bg-slate-100">
                            <Sigma className="h-3.5 w-3.5" /> LaTeX
                        </button>
                    </div>
                </div>
                <Dialog open={mathOpen} onOpenChange={setMathOpen}>
                    {/* Keep the focus in the text box (not on the LaTeX button) after the window closes */}
                    <DialogContent className="max-h-[85vh] gap-0 overflow-y-auto p-4 sm:max-w-xl"
                        onCloseAutoFocus={(e) => { e.preventDefault(); setTimeout(() => areaRef.current?.focus(), 0); }}>
                        {mathOpen && (
                            <MathInsertWindow onInsert={insertAtCursor} onClose={() => setMathOpen(false)}
                                onInsertExample={(example) => onChange(value.trim() ? `${value.trimEnd()}\n\n${example}` : example)} />
                        )}
                    </DialogContent>
                </Dialog>
                {mode === "write" ? (
                    <textarea id={id} aria-label={label} ref={areaRef} value={value} rows={rows} maxLength={maxLength}
                        onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
                        className="block w-full resize-y bg-white p-3 text-[14px] leading-relaxed text-slate-800 outline-none placeholder:text-slate-400" />
                ) : (
                    <div className="min-h-24 p-3 text-[15px] leading-relaxed text-slate-900" style={{ minHeight: rows * 22 }}>
                        {value.trim() ? <MathPreview html={mathTextToHtml(value)} /> : <span className="text-sm text-slate-400">Nothing to preview yet.</span>}
                    </div>
                )}
            </div>
        </div>
    );
}
