// /sitemap.xml: the public pages search engines should index (INDEXED_PATHS in src/lib/site.ts) and every
// public ladder page (src/lib/publicLadders.ts) and problem page (src/lib/publicProblems.ts). Rebuilt at most once an hour.
import type { MetadataRoute } from "next";
import { INDEXED_PATHS, SITE_URL } from "@/lib/site";
import { getPublicCatalog } from "@/lib/publicLadders";
import { getPublicProblems } from "@/lib/publicProblems";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const [{ ladders }, problems] = await Promise.all([getPublicCatalog(), getPublicProblems()]);
    return [
        ...INDEXED_PATHS.map((path) => ({ url: path === "/" ? `${SITE_URL}/` : `${SITE_URL}${path}` })),
        ...ladders.map((l) => ({ url: `${SITE_URL}/ladders/${l.slug}`, lastModified: l.updatedAt })),
        ...problems.map((p) => ({ url: `${SITE_URL}/problems/${p.no}`, lastModified: p.updatedAt })),
    ];
}
