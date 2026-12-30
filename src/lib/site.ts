// Site address and search-engine settings (SEO, 2026-12-24).
//
// The domain is not final yet. When it is bought:
//   1. In Netlify, add the domain and make it the primary domain (netlify.app then redirects to it).
//   2. Set NEXT_PUBLIC_SITE_URL=https://<new domain> in Netlify and redeploy.
// Until then the address comes from Netlify's own URL variable (the primary domain), or the fallback below.
// Canonical links, the sitemap, robots.txt, Open Graph tags and structured data all use SITE_URL.
import type { Metadata } from "next";

const FALLBACK_URL = "https://mathcomm1.netlify.app";

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || process.env.URL || FALLBACK_URL).replace(/\/+$/, "");

export const SITE_NAME = "Math Quest";
export const SITE_OPERATOR = "M&B Math LLC";

/** Donations (PayPal): the header's Donate button, the ☰ menu and the Home card all use this one link */
export const DONATE_URL = "https://paypal.me/noilab8128";

export const SITE_TITLE = "Math Quest: Olympiad math problems, one step at a time";
export const SITE_DESCRIPTION =
    "Original competition-style math problems in ladders of short, solvable steps, from a Kangaroo-level warm-up to an olympiad-style Challenge. Free to start.";

/**
 * Netlify sets CONTEXT to "production", "deploy-preview" or "branch-deploy" during the build.
 * Preview and branch sites are copies of the real one, so search engines are told not to index them.
 * Locally CONTEXT is unset and the production rules apply.
 */
export const IS_INDEXABLE_DEPLOY = !process.env.CONTEXT || process.env.CONTEXT === "production";

/** Public pages that search engines should index (also the sitemap). /team is left out until it has real content,
 * /careers until there are openings (2026-12-30). */
export const INDEXED_PATHS = [
    "/",
    "/ladders",
    "/about",
    "/faq",
    "/contact",
    "/vision",
    "/roadmap",
    "/social-impact",
    "/partners",
    "/community-guidelines",
    "/terms",
    "/privacy",
    "/cookie-policy",
] as const;

/** The share picture made by src/app/opengraph-image.tsx. A page that sets its own share text must name it again. */
const SHARE_IMAGE = { url: "/opengraph-image", width: 1200, height: 630, alt: SITE_TITLE };

/** Title, description, canonical link and share-card text for one public page. */
export function pageMetadata({ title, description, path }: { title: string; description: string; path: string }): Metadata {
    return {
        title,
        description,
        alternates: { canonical: path },
        openGraph: { type: "website", siteName: SITE_NAME, locale: "en_US", url: path, title, description, images: [SHARE_IMAGE] },
        twitter: { card: "summary_large_image", title, description, images: [SHARE_IMAGE] },
    };
}

/** Structured data (schema.org) for the site and the company that runs it. */
export const SITE_JSON_LD = {
    "@context": "https://schema.org",
    "@graph": [
        {
            "@type": "Organization",
            "@id": `${SITE_URL}/#organization`,
            name: SITE_OPERATOR,
            url: SITE_URL,
            logo: `${SITE_URL}/noilab_logo.png`,
        },
        {
            "@type": "WebSite",
            "@id": `${SITE_URL}/#website`,
            name: SITE_NAME,
            alternateName: "MathQuest",
            url: SITE_URL,
            description: SITE_DESCRIPTION,
            inLanguage: "en",
            publisher: { "@id": `${SITE_URL}/#organization` },
        },
    ],
};
