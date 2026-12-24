// /robots.txt. Signed-in areas are left out; they only redirect to the sign-in page for a crawler anyway.
// The sign-in page and /team stay crawlable so search engines can read their "noindex" header (next.config.ts).
import type { MetadataRoute } from "next";
import { IS_INDEXABLE_DEPLOY, SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
    if (!IS_INDEXABLE_DEPLOY) {
        return { rules: { userAgent: "*", disallow: "/" } };
    }
    return {
        rules: {
            userAgent: "*",
            allow: "/",
            disallow: ["/api/", "/admin", "/dashboard", "/settings", "/onboarding"],
        },
        sitemap: `${SITE_URL}/sitemap.xml`,
    };
}
