// 404 page for addresses that do not exist (and for notFound() calls outside the info pages).
// Same frame as the info pages (PublicFrame): the app header for signed-in people, the public header otherwise, so
// there is always a way back. Inside the info pages (e.g. a hidden ladder) src/app/(info)/not-found.tsx is used
// instead, because that frame already has the header and footer.
// Nothing here reads the session on the server: a server-side session read in the root 404 made every page of the
// site, the landing page included, render per request (2026-12-30).
import type { Metadata } from "next";
import PublicFrame from "@/components/PublicFrame";
import NotFoundContent from "@/components/NotFoundContent";

export const metadata: Metadata = {
    title: "Page not found",
    robots: { index: false, follow: true },
};

export default function NotFound() {
    return (
        <PublicFrame>
            <NotFoundContent />
        </PublicFrame>
    );
}
