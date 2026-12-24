
import { withAuth } from "next-auth/middleware";
import { NextResponse } from "next/server";
import { canReview, isAdminRole, reviewerMayOpen } from "@/lib/roles";
import { sessionExpired } from "@/lib/sessionPolicy";

export default withAuth(
    function middleware(req) {
        // A session past its overall or inactivity limit counts as signed out (src/lib/sessionPolicy.ts)
        const isAuth = !!req.nextauth.token && !sessionExpired(req.nextauth.token);
        const url = req.nextUrl.clone();

        // Root is landing, it's public. Dashboard requires auth.
        const isLogin = url.pathname === "/login";

        // Auth user trying to access login -> redirect to dashboard
        if (isAuth && isLogin) {
            url.pathname = "/dashboard";
            return NextResponse.redirect(url);
        }

        // Protect admin routes: admins see everything; reviewers only the problem-review pages (src/lib/roles.ts).
        // This only steers the browser; every admin API checks the role in the database again.
        const isAdminRoute = url.pathname.startsWith("/admin");
        if (isAdminRoute) {
            const userRole = req.nextauth.token?.role;
            const allowed = isAdminRole(userRole) || (canReview(userRole) && reviewerMayOpen(url.pathname));
            if (!allowed) {
                url.pathname = canReview(userRole) ? "/admin/reviews" : "/dashboard";
                return NextResponse.redirect(url);
            }
        }

        // Onboarding checks
        const isOnboardingRoute = url.pathname.startsWith("/onboarding");
        
        if (isAuth) {
            const isOnboarded = req.nextauth.token?.is_onboarded === true;
            
            // If authenticated but not onboarded, strictly force to /onboarding
            // Escape hatch: Allow requests to /api/ (for saving data)
            if (!isOnboarded && !isOnboardingRoute && !url.pathname.startsWith('/api/')) {
                url.pathname = "/onboarding";
                return NextResponse.redirect(url);
            }

            // If already onboarded and trying to access onboarding, redirect to dashboard
            if (isOnboarded && isOnboardingRoute) {
                url.pathname = "/dashboard";
                return NextResponse.redirect(url);
            }
        }
    },
    {
        callbacks: {
            authorized: ({ req, token }) => {
                const url = req.nextUrl.clone();

                // Info pages (About, FAQ, legal, …) are public so visitors can read the Terms and
                // Privacy Policy before signing up. Everything else still requires sign-in.
                const INFO_PAGES = [
                    "/about", "/faq", "/terms", "/privacy", "/cookie-policy", "/community-guidelines",
                    "/contact", "/team", "/vision", "/roadmap", "/careers", "/partners", "/social-impact",
                ];
                const isPublicRoute =
                    url.pathname === "/" || url.pathname === "/login" || url.pathname === "/top-secret" ||
                    INFO_PAGES.includes(url.pathname);

                // Return true if signed in (and the session has not run out) or if accessing public pages
                return (!!token && !sessionExpired(token)) || isPublicRoute;
            },
        },
    }
);

export const config = {
    matcher: [
        /*
         * Match all request paths except for the ones starting with:
         * - api (API routes)
         * - _next/static (static files)
         * - _next/image (image optimization files)
         * - favicon.ico and other metadata files
         */
        "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|ico)).*)",
    ],
};
