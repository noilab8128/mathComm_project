// One public problem page (/problems/<number>), 2026-12-30: where shared links land.
// Shows the statement, its ladder and step, and an answer box that leads to sign-up (the answer is kept and
// filled in afterwards). Never the answer, solution or hints (src/lib/publicProblems.ts).
// Built at deploy time for every public problem and refreshed at most once an hour; hidden problems are 404.
import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DifficultyBadge } from "@/components/DifficultyRating";
import JsonLd from "@/components/JsonLd";
import StatementText from "@/components/ladders/StatementText";
import AnswerGate from "@/components/share/AnswerGate";
import ShareButton from "@/components/share/ShareButton";
import ShareVisit from "@/components/share/ShareVisit";
import { SITE_NAME, SITE_URL, pageMetadata } from "@/lib/site";
import { excerpt } from "@/lib/publicLadders";
import { getPublicProblem, getPublicProblems, problemPath, problemTitle } from "@/lib/publicProblems";

export const revalidate = 3600;

type Params = { params: Promise<{ no: string }> };

export async function generateStaticParams() {
    return (await getPublicProblems()).map((p) => ({ no: String(p.no) }));
}

export async function generateMetadata({ params }: Params) {
    const problem = await getPublicProblem(Number((await params).no));
    if (!problem) return { title: "Problem not found", robots: { index: false } };
    const title = `${problemTitle(problem)}: a ${problem.field} problem`;
    const description = excerpt(problem.statement, 155);
    const base = pageMetadata({ title, description, path: problemPath(problem.no) });
    // The problem's own picture instead of the site picture (src/app/(info)/problems/[no]/card/[shape]/route.tsx)
    const image = { url: `${problemPath(problem.no)}/card/wide`, width: 1200, height: 630, alt: `${problemTitle(problem)} on ${SITE_NAME}` };
    return {
        ...base,
        openGraph: { ...base.openGraph, images: [image] },
        twitter: { ...base.twitter, images: [image] },
    };
}

export default async function ProblemPage({ params }: Params) {
    const problem = await getPublicProblem(Number((await params).no));
    if (!problem) notFound();

    const title = problemTitle(problem);
    const url = `${SITE_URL}${problemPath(problem.no)}`;
    const jsonLd = {
        "@context": "https://schema.org",
        "@type": "Quiz",
        "@id": `${url}#problem`,
        name: title,
        description: excerpt(problem.statement, 300),
        url,
        inLanguage: "en",
        educationalUse: "Practice",
        isAccessibleForFree: true,
        about: [problem.field, problem.area, problem.topic].filter(Boolean),
        isPartOf: problem.ladderSlug ? { "@type": "LearningResource", name: problem.ladderName, url: `${SITE_URL}/ladders/${problem.ladderSlug}` } : { "@id": `${SITE_URL}/#website` },
        provider: { "@id": `${SITE_URL}/#organization` },
    };

    return (
        <div className="bg-slate-50">
            <JsonLd data={jsonLd} />
            <ShareVisit problemId={problem.id} />
            <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
                <nav aria-label="Breadcrumb" className="text-sm text-slate-500">
                    <Link href="/ladders" className="hover:text-slate-900">Ladders</Link>
                    {problem.ladderSlug && (
                        <>
                            <span className="mx-2 text-slate-300">/</span>
                            <Link href={`/ladders/${problem.ladderSlug}`} className="hover:text-slate-900">{problem.ladderName}</Link>
                        </>
                    )}
                </nav>

                <header className="mt-4 flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                        <div className="text-xs font-medium uppercase tracking-[0.08em] text-slate-500">
                            {[problem.field, problem.topic || problem.area].filter(Boolean).join(" · ")}
                        </div>
                        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-slate-900">{problem.ladderName}</h1>
                        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-600">
                            {problem.stepLabel && (
                                <span>
                                    {/* stepTotal counts the Challenge too */}
                                    {!problem.isChallenge && problem.stepIndex && problem.stepTotal && problem.stepTotal > 1
                                        ? `Step ${problem.stepIndex} of ${problem.stepTotal - 1}`
                                        : problem.stepLabel}
                                </span>
                            )}
                            <DifficultyBadge difficulty={problem.difficulty} />
                        </div>
                    </div>
                    <ShareButton problemId={problem.id} no={problem.no} title={title} />
                </header>

                <section aria-label="Problem" className="mt-6 rounded-lg border border-slate-200 bg-white p-6">
                    <StatementText text={problem.statement} className="font-serif text-lg leading-relaxed text-slate-900" />
                </section>

                <div className="mt-4">
                    <AnswerGate problemId={problem.id} />
                </div>

                {problem.ladderSlug && problem.stepTotal && (
                    <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5 text-sm text-slate-600">
                        {problem.isChallenge ? (
                            <>
                                This is the Challenge of the <span className="font-medium text-slate-900">{problem.ladderName}</span> ladder.{" "}
                                {problem.stepTotal - 1} shorter steps lead up to it, each checked by computer, with hints when you are stuck.
                            </>
                        ) : (
                            <>
                                This is {problem.stepLabel || "a step"} of the <span className="font-medium text-slate-900">{problem.ladderName}</span> ladder:{" "}
                                {problem.stepTotal - 1} short {problem.stepTotal - 1 === 1 ? "step builds" : "steps build"} up to an olympiad-style Challenge.
                            </>
                        )}{" "}
                        <Link href={`/ladders/${problem.ladderSlug}`} className="font-medium text-slate-900 underline underline-offset-4">
                            See the ladder
                        </Link>
                    </section>
                )}
            </div>
        </div>
    );
}
