// One public ladder page (/ladders/<slug>), 2026-12-24. Shows the Challenge and Step 1 statements, the step list,
// and "Beyond the ladder"; never answers, hints, solutions or the middle steps' statements (src/lib/publicLadders.ts).
// "Start this ladder" goes through sign-up and opens Step 1 (src/lib/safeNext.ts).
import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Lock } from "lucide-react";
import { DifficultyBadge } from "@/components/DifficultyRating";
import JsonLd from "@/components/JsonLd";
import StatementText from "@/components/ladders/StatementText";
import LadderStartButtons from "@/components/ladders/LadderStartButtons";
import ShareButton from "@/components/share/ShareButton";
import { getPublicProblems } from "@/lib/publicProblems";
import { SITE_NAME, SITE_URL, pageMetadata } from "@/lib/site";
import { excerpt, getPublicCatalog, getPublicLadder, signupHref, solveHref, type PublicLadder, type PublicStep } from "@/lib/publicLadders";

type Params = { params: Promise<{ slug: string }> };

// Every public ladder is built ahead (at deploy time) and refreshed at most once an hour, like the catalog cache in
// src/lib/publicLadders.ts. A ladder made public later is built on its first visit and then cached the same way.
export const revalidate = 3600;

export async function generateStaticParams() {
    const { ladders } = await getPublicCatalog();
    return ladders.map((l) => ({ slug: l.slug }));
}

function titleOf(l: PublicLadder) {
    const before = l.steps.length - 1;
    return `${l.name}: ${before} ${before === 1 ? "step" : "steps"} to a ${l.field} challenge`;
}

export async function generateMetadata({ params }: Params) {
    const ladder = await getPublicLadder((await params).slug);
    if (!ladder) return { title: "Ladder not found", robots: { index: false } };
    const challenge = ladder.steps[ladder.steps.length - 1];
    const base = pageMetadata({
        title: titleOf(ladder),
        description: excerpt(challenge.statement, 155) || `A ${ladder.steps.length}-step ${ladder.field} ladder on ${SITE_NAME}.`,
        path: `/ladders/${ladder.slug}`,
    });
    // Link previews show the Challenge's own picture (src/app/(info)/problems/[no]/card/[shape]/route.tsx)
    const no = (await getPublicProblems()).find((p) => p.id === challenge.id)?.no;
    if (!no) return base;
    const image = { url: `/problems/${no}/card/wide`, width: 1200, height: 630, alt: `${ladder.name} on ${SITE_NAME}` };
    return { ...base, openGraph: { ...base.openGraph, images: [image] }, twitter: { ...base.twitter, images: [image] } };
}

function ProblemCard({ step, heading }: { step: PublicStep; heading: string }) {
    return (
        <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between gap-4">
                <h2 className="text-xs font-medium uppercase tracking-[0.08em] text-slate-500">{heading}</h2>
                <DifficultyBadge difficulty={step.difficulty} />
            </div>
            <div className="mt-4 border-l-2 border-slate-900 pl-5">
                <StatementText text={step.statement ?? ""} className="font-serif text-[17px] leading-[1.7] text-slate-900" />
            </div>
        </section>
    );
}

export default async function LadderPage({ params }: Params) {
    const { slug } = await params;
    const [ladder, catalog, problems] = await Promise.all([getPublicLadder(slug), getPublicCatalog(), getPublicProblems()]);
    if (!ladder) notFound();

    const first = ladder.steps[0];
    const challenge = ladder.steps[ladder.steps.length - 1];
    const challengeNo = problems.find((p) => p.id === challenge.id)?.no;
    const research = ladder.extras.filter((x) => x.kind === "research");
    const similar = ladder.extras.filter((x) => x.kind === "similar");
    const related = catalog.ladders
        .filter((l) => l.field === ladder.field && l.slug !== ladder.slug)
        .sort((a, b) => Math.abs(a.maxDifficulty - ladder.maxDifficulty) - Math.abs(b.maxDifficulty - ladder.maxDifficulty) || a.name.localeCompare(b.name))
        .slice(0, 4);
    const url = `${SITE_URL}/ladders/${ladder.slug}`;

    const jsonLd = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "LearningResource",
                "@id": `${url}#ladder`,
                name: ladder.name,
                headline: titleOf(ladder),
                description: excerpt(challenge.statement, 300),
                url,
                inLanguage: "en",
                learningResourceType: "Problem set",
                educationalUse: "Practice",
                isAccessibleForFree: true,
                about: [ladder.field, ladder.area, ladder.topic].filter(Boolean),
                numberOfItems: ladder.steps.length,
                dateCreated: ladder.createdAt,
                dateModified: ladder.updatedAt,
                isPartOf: { "@id": `${SITE_URL}/#website` },
                provider: { "@id": `${SITE_URL}/#organization` },
            },
            {
                "@type": "BreadcrumbList",
                itemListElement: [
                    { "@type": "ListItem", position: 1, name: "Ladders", item: `${SITE_URL}/ladders` },
                    { "@type": "ListItem", position: 2, name: ladder.field, item: `${SITE_URL}/ladders#${ladder.fieldSlug}` },
                    { "@type": "ListItem", position: 3, name: ladder.name, item: url },
                ],
            },
        ],
    };

    return (
        <div className="bg-slate-50">
            <JsonLd data={jsonLd} />
            <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
                <nav aria-label="Breadcrumb" className="text-sm text-slate-500">
                    <Link href="/ladders" className="hover:text-slate-900">Ladders</Link>
                    <span className="mx-2 text-slate-300">/</span>
                    <Link href={`/ladders#${ladder.fieldSlug}`} className="hover:text-slate-900">{ladder.field}</Link>
                    {ladder.area && (
                        <>
                            <span className="mx-2 text-slate-300">/</span>
                            <span>{ladder.area}</span>
                        </>
                    )}
                </nav>

                <header className="mt-4 flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                        <div className="text-xs font-medium uppercase tracking-[0.08em] text-slate-500">Ladder · {ladder.field}</div>
                        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">{ladder.name}</h1>
                        <p className="tnum mt-2 text-sm text-slate-600">
                            {ladder.steps.length} problems · Difficulty {ladder.minDifficulty} → {ladder.maxDifficulty}
                            {ladder.topic ? ` · ${ladder.topic}` : ladder.area ? ` · ${ladder.area}` : ""}
                        </p>
                    </div>
                    {/* Shares the Challenge's page: the picture and the answer box are there */}
                    {challengeNo && <ShareButton problemId={challenge.id} no={challengeNo} title={`${ladder.name} · Challenge`} label="Share the Challenge" />}
                </header>

                <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
                    <div className="space-y-6">
                        {challenge.statement && <ProblemCard step={challenge} heading="The Challenge" />}
                        {first.statement && first.id !== challenge.id && <ProblemCard step={first} heading={`Where it starts · ${first.label}`} />}

                        {/* Start: through sign-up when signed out, straight into the app when signed in */}
                        <section className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <h2 className="font-semibold text-slate-900">Climb it one step at a time</h2>
                                <p className="mt-1 text-sm text-slate-600">
                                    {ladder.steps.length - 1} steps lead up to the Challenge. Every answer is checked by computer, with hints when you are stuck.
                                </p>
                            </div>
                            <LadderStartButtons
                                firstLabel={first.label}
                                solveHref={solveHref(first.id)}
                                signupHref={signupHref(first.id)}
                                signinHref={signupHref(first.id, "signin")}
                            />
                        </section>

                        {(research.length > 0 || similar.length > 0) && (
                            <section aria-labelledby="beyond" className="rounded-lg border border-slate-200 bg-white p-6">
                                <h2 id="beyond" className="text-lg font-semibold tracking-tight text-slate-900">Beyond the ladder</h2>
                                {research.length > 0 && (
                                    <div className="mt-4">
                                        <h3 className="text-xs font-medium uppercase tracking-[0.08em] text-slate-500">Research problems</h3>
                                        <ul className="mt-2 divide-y divide-slate-100">
                                            {research.map((x) => (
                                                <li key={x.title} className="py-3">
                                                    <div className="font-medium text-slate-900">{x.title}</div>
                                                    {x.meta && <div className="mt-0.5 text-xs text-slate-500">{x.meta}</div>}
                                                    {x.body && <StatementText text={x.body} className="mt-1.5 text-sm leading-relaxed text-slate-700" />}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                                {similar.length > 0 && (
                                    <div className="mt-4">
                                        <h3 className="text-xs font-medium uppercase tracking-[0.08em] text-slate-500">Similar olympiad problems</h3>
                                        <ul className="mt-2 divide-y divide-slate-100">
                                            {similar.map((x) => (
                                                <li key={x.title} className="flex items-start justify-between gap-4 py-3">
                                                    <div>
                                                        <div className="font-medium text-slate-900">{x.title}</div>
                                                        {x.meta && <div className="mt-0.5 text-xs text-slate-500">{x.meta}</div>}
                                                    </div>
                                                    {x.link && (
                                                        <a href={x.link} target="_blank" rel="nofollow noopener noreferrer" className="flex shrink-0 items-center gap-1 text-xs text-slate-500 hover:text-slate-900">
                                                            Source <ExternalLink className="h-3.5 w-3.5" />
                                                        </a>
                                                    )}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                            </section>
                        )}
                    </div>

                    <aside className="space-y-6">
                        {/* Challenge on top, Step 1 at the bottom: the same order as the problem window's learning path */}
                        <section aria-labelledby="path" className="rounded-lg border border-slate-200 bg-white">
                            <div className="border-b border-slate-200 px-5 py-3">
                                <h2 id="path" className="text-sm font-semibold text-slate-900">The ladder</h2>
                                <p className="mt-0.5 text-xs text-slate-500">Start at the bottom and climb.</p>
                            </div>
                            <ol className="divide-y divide-slate-100">
                                {[...ladder.steps].reverse().map((s) => {
                                    const shown = !!s.statement;
                                    return (
                                        <li key={s.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                                            <span className={`text-sm ${s.label === "Challenge" ? "font-semibold text-slate-900" : "text-slate-700"}`}>{s.label}</span>
                                            <span className="flex items-center gap-2">
                                                {!shown && <Lock className="h-3.5 w-3.5 text-slate-300" aria-label="Shown after you sign up" />}
                                                <DifficultyBadge difficulty={s.difficulty} />
                                            </span>
                                        </li>
                                    );
                                })}
                            </ol>
                            <p className="border-t border-slate-200 px-5 py-2.5 text-[11px] text-slate-500">
                                The steps between open when you start the ladder.
                            </p>
                        </section>

                        {related.length > 0 && (
                            <section aria-labelledby="more" className="rounded-lg border border-slate-200 bg-white">
                                <h2 id="more" className="border-b border-slate-200 px-5 py-3 text-sm font-semibold text-slate-900">
                                    More {ladder.field} ladders
                                </h2>
                                <ul className="divide-y divide-slate-100">
                                    {related.map((l) => (
                                        <li key={l.slug}>
                                            <Link href={`/ladders/${l.slug}`} className="flex items-center justify-between gap-3 px-5 py-2.5 hover:bg-slate-50">
                                                <span className="text-sm text-slate-800">{l.name}</span>
                                                <span className="tnum shrink-0 text-xs text-slate-500">{l.minDifficulty} → {l.maxDifficulty}</span>
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                                <Link href={`/ladders#${ladder.fieldSlug}`} className="block border-t border-slate-200 px-5 py-2.5 text-xs text-slate-600 hover:text-slate-900">
                                    All {ladder.field} ladders →
                                </Link>
                            </section>
                        )}
                    </aside>
                </div>
            </div>
        </div>
    );
}
