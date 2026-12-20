"use client";
// The problem a Community post is about, shown beside the post (2026-12-20): its text on the left, the post and
// comments on the right, so a reader can read, discuss and solve without leaving the post.
// "Solve this problem" opens the regular problem window (ProblemDialog, unchanged) on top of this page; closing it
// returns to the same place. The problem is read with the public key like Home does (no answers), and its text is
// rendered by /api/preview exactly as in the problem window.

import { useEffect, useState } from "react";
import { Loader2, PencilLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import MathPreview from "@/components/MathPreview";
import { ProblemDialog, convertSupabaseProblem } from "@/components/ProblemDialog";
import { problemsAPI, type Problem as SupabaseProblem } from "@/lib/supabase";
import type { PostDetail } from "@/lib/communityShared";

type Summary = NonNullable<PostDetail["problem"]>;

export default function LinkedProblemPanel({ problem, onClosed }: { problem: Summary; onClosed?: () => void }) {
    const [row, setRow] = useState<SupabaseProblem | null>(null);
    const [html, setHtml] = useState<string>("");
    const [state, setState] = useState<"loading" | "ready" | "missing">("loading");
    const [open, setOpen] = useState(false);

    useEffect(() => {
        let gone = false;
        (async () => {
            try {
                const data = (await problemsAPI.getById(problem.id)) as SupabaseProblem;
                if (gone) return;
                setRow(data);
                let rendered = data.content || "";
                try {
                    const res = await fetch("/api/preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: data.content || "" }) });
                    const payload = await res.json().catch(() => ({}));
                    if (res.ok && typeof payload.html === "string" && payload.html) rendered = payload.html;
                } catch { /* show the raw text */ }
                if (gone) return;
                setHtml(rendered);
                setState("ready");
            } catch {
                if (!gone) setState("missing");
            }
        })();
        return () => { gone = true; };
    }, [problem.id]);

    const openWindow = () => {
        setOpen(true);
        // Same record Home keeps when a problem is opened (the server ignores a second start)
        fetch("/api/user/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ problemId: problem.id }) }).catch(() => {});
    };

    return (
        <section aria-label="Linked problem" className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-4">
                <div className="text-[11px] uppercase tracking-wide text-slate-500">Problem</div>
                <h2 className="font-semibold leading-snug text-slate-900">{problem.title}</h2>
                <div className="text-xs text-slate-500">
                    {problem.difficulty ? `Difficulty ${problem.difficulty}` : ""}{problem.category ? `${problem.difficulty ? " · " : ""}${problem.category}` : ""}
                </div>
            </div>

            <div className="px-5 py-4">
                {state === "loading" && (
                    <div className="flex items-center gap-2 py-6 text-sm text-slate-400"><Loader2 className="h-4 w-4 animate-spin" /> Loading the problem…</div>
                )}
                {state === "missing" && (
                    <p className="py-6 text-sm text-slate-500">This problem is not available right now.</p>
                )}
                {state === "ready" && (
                    html
                        ? <MathPreview html={html} className="font-serif text-[16px] leading-[1.7] text-slate-900" />
                        : <p className="text-sm italic text-slate-400">No problem text.</p>
                )}
            </div>

            {state === "ready" && row && (
                <div className="border-t border-slate-100 px-5 py-3">
                    <Button onClick={openWindow} className="w-full"><PencilLine className="mr-1.5 h-4 w-4" /> Solve this problem</Button>
                    <p className="mt-1.5 text-center text-[11px] text-slate-500">Opens the problem window here. Close it to come back to the post.</p>
                </div>
            )}

            {row && (
                <Dialog open={open} onOpenChange={(o) => { if (!o) { setOpen(false); onClosed?.(); } }}>
                    {open && <ProblemDialog key={row.id} problem={convertSupabaseProblem(row)} />}
                </Dialog>
            )}
        </section>
    );
}
