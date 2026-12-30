// The picture of one problem: /problems/<number>/card/wide (link previews, 1200 x 630) and
// /problems/<number>/card/tall (to save and post, 1080 x 1350). Drawn by src/lib/shareCard.tsx.
// Built at deploy time for every public problem and refreshed at most once an hour, like the page itself.
// Under /problems (not /api) because robots.txt keeps crawlers out of /api, and X only shows allowed images.
import { getPublicProblem, getPublicProblems } from "@/lib/publicProblems";
import { problemCard, type CardShape } from "@/lib/shareCard";

export const revalidate = 3600;

type Params = { params: Promise<{ no: string; shape: string }> };

export async function generateStaticParams() {
    const problems = await getPublicProblems();
    return problems.flatMap((p) => (["wide", "tall"] as const).map((shape) => ({ no: String(p.no), shape })));
}

export async function GET(_request: Request, { params }: Params) {
    const { no, shape } = await params;
    if (shape !== "wide" && shape !== "tall") return new Response("Not found", { status: 404 });
    const problem = await getPublicProblem(Number(no));
    if (!problem) return new Response("Not found", { status: 404 });
    const image = await problemCard(problem, shape as CardShape);
    image.headers.set("Cache-Control", "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400");
    return image;
}
