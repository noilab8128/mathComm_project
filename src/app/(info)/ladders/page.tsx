// Public list of every ladder (/ladders), grouped by field, 2026-12-24. One page with plain links, so search engines
// reach every ladder page; the field buttons jump to each group. Data: src/lib/publicLadders.ts (kept for an hour).
import React from "react";
import Link from "next/link";
import { DifficultyBadge } from "@/components/DifficultyRating";
import { pageMetadata } from "@/lib/site";
import { excerpt, getPublicCatalog, type PublicLadder } from "@/lib/publicLadders";

export const metadata = pageMetadata({
    title: "Competition math ladders by topic",
    description:
        "Browse every Math Quest ladder: number theory, algebra, combinatorics, geometry and probability problems that climb in short steps to an olympiad-style challenge.",
    path: "/ladders",
});

function LadderRow({ l }: { l: PublicLadder }) {
    const challenge = l.steps[l.steps.length - 1];
    return (
        <li>
            <Link href={`/ladders/${l.slug}`} className="flex flex-col gap-2 px-5 py-4 hover:bg-slate-50 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                <div className="min-w-0">
                    <div className="font-medium text-slate-900">{l.name}</div>
                    <div className="mt-0.5 text-xs text-slate-500">{[l.area, l.topic].filter(Boolean).join(" › ")}</div>
                    {challenge.statement && (
                        <p className="mt-1.5 line-clamp-2 font-serif text-[15px] leading-snug text-slate-700">{excerpt(challenge.statement, 220)}</p>
                    )}
                </div>
                <div className="tnum flex shrink-0 items-center gap-3 text-xs text-slate-500 sm:flex-col sm:items-end sm:gap-1.5">
                    <span>{l.steps.length} problems · {l.minDifficulty} → {l.maxDifficulty}</span>
                    <DifficultyBadge difficulty={challenge.difficulty} />
                </div>
            </Link>
        </li>
    );
}

// Kept for an hour, like the catalog it shows (src/lib/publicLadders.ts)
export const revalidate = 3600;

export default async function LaddersPage() {
    const { ladders, fields, problemCount } = await getPublicCatalog();
    // Fields in the order of the field list; anything without a field goes last
    const order = [...fields.map((f) => f.name), ...[...new Set(ladders.map((l) => l.field))].filter((n) => !fields.some((f) => f.name === n))];
    const groups = order
        .map((name) => ({
            name,
            slug: ladders.find((l) => l.field === name)?.fieldSlug ?? name,
            items: ladders
                .filter((l) => l.field === name)
                .sort((a, b) => a.maxDifficulty - b.maxDifficulty || a.minDifficulty - b.minDifficulty || a.name.localeCompare(b.name)),
        }))
        .filter((g) => g.items.length > 0);

    return (
        <div className="bg-slate-50">
            <section className="border-b border-slate-200 bg-white">
                <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
                    <div className="text-xs font-medium uppercase tracking-[0.08em] text-slate-500">Competition mathematics, step by step</div>
                    <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">Ladders</h1>
                    <p className="mt-3 max-w-2xl text-slate-600">
                        Each ladder climbs from a warm-up to an olympiad-style Challenge in short, solvable steps. Read the Challenge,
                        then start from Step 1.
                    </p>
                    <p className="tnum mt-3 text-sm text-slate-500">
                        {ladders.length} ladders · {problemCount} problems · {groups.length} fields
                    </p>
                    <nav aria-label="Fields" className="mt-6 flex flex-wrap gap-2">
                        {groups.map((g) => (
                            <a key={g.slug} href={`#${g.slug}`} className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:border-slate-400 hover:bg-slate-50">
                                {g.name} <span className="tnum text-slate-400">{g.items.length}</span>
                            </a>
                        ))}
                    </nav>
                </div>
            </section>

            <div className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6">
                {groups.length === 0 && <p className="text-sm text-slate-500">Ladders could not be loaded. Please try again in a moment.</p>}
                {groups.map((g) => (
                    <section key={g.slug} id={g.slug} aria-labelledby={`${g.slug}-h`} className="scroll-mt-20">
                        <div className="flex items-baseline justify-between gap-4">
                            <h2 id={`${g.slug}-h`} className="text-xl font-semibold tracking-tight text-slate-900">{g.name}</h2>
                            <span className="tnum text-sm text-slate-500">{g.items.length} ladders</span>
                        </div>
                        <ul className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                            {g.items.map((l) => (
                                <LadderRow key={l.slug} l={l} />
                            ))}
                        </ul>
                    </section>
                ))}
            </div>
        </div>
    );
}
