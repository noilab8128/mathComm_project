"use client";

// Answer box on a public problem page (2026-12-30). Anyone can type an answer; checking it needs an account.
// The answer is kept in this browser (PENDING_ANSWER_KEY) and put into the answer box when the problem opens
// after sign-up or sign-in (src/components/Problems.tsx). Nothing is checked or sent here.
import { useState } from "react";
import { useSession } from "next-auth/react";
import { ArrowRight } from "lucide-react";
import { PENDING_ANSWER_KEY, authThenOpenPath, openProblemPath, sharedFrom, type PendingAnswer } from "@/lib/shareLinks";

export default function AnswerGate({ problemId }: { problemId: string }) {
    const signedIn = useSession().status === "authenticated";
    const [answer, setAnswer] = useState("");

    const keep = () => {
        if (!answer.trim()) return;
        try {
            const pending: PendingAnswer = { problemId, answer: answer.trim(), at: Date.now() };
            localStorage.setItem(PENDING_ANSWER_KEY, JSON.stringify(pending));
        } catch {
            // storage blocked: they type it again after signing in
        }
    };

    // A visitor from a shared link carries the source into sign-up (counted when onboarding finishes)
    const go = (mode: "open" | "signup" | "signin") => {
        keep();
        const via = sharedFrom(window.location.search);
        window.location.assign(mode === "open" ? openProblemPath(problemId) : authThenOpenPath(problemId, mode, via));
    };

    return (
        <form
            onSubmit={(e) => { e.preventDefault(); go(signedIn ? "open" : "signup"); }}
            className="rounded-lg border border-slate-200 bg-white p-5"
        >
            <label htmlFor="gate-answer" className="text-sm font-semibold text-slate-900">Your answer</label>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input
                    id="gate-answer"
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                    inputMode="text"
                    autoComplete="off"
                    placeholder="e.g. 42 or 3/8"
                    className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-200 sm:max-w-xs"
                />
                <button type="submit" className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800">
                    {signedIn ? "Check in Math Quest" : "Check my answer"} <ArrowRight className="h-4 w-4" aria-hidden />
                </button>
            </div>
            <p className="mt-2 text-xs text-slate-500">
                {signedIn
                    ? "Opens this problem in Math Quest with your answer filled in."
                    : "Create a free account to check it. Your answer is kept and filled in for you."}
                {!signedIn && (
                    <>
                        {" "}
                        <button type="button" onClick={() => go("signin")} className="font-medium text-slate-700 underline underline-offset-2 hover:text-slate-900">
                            Have an account? Sign in
                        </button>
                    </>
                )}
            </p>
        </form>
    );
}
