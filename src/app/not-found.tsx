// 404 page for addresses that do not exist (and for notFound() calls outside the info pages).
// Same frame as the info pages (src/app/(info)/layout.tsx): the app header for signed-in people, the public header
// otherwise, so there is always a way back. Inside the info pages (e.g. a hidden ladder) src/app/(info)/not-found.tsx
// is used instead, because that frame already has the header and footer.
import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import LandingHeader from "@/components/LandingHeader";
import Header from "@/components/header";
import Footer from "@/components/footer";
import NotFoundContent from "@/components/NotFoundContent";
import { authOptions } from "@/lib/auth";

export const metadata: Metadata = {
    title: "Page not found",
    robots: { index: false, follow: true },
};

export default async function NotFound() {
    const session = await getServerSession(authOptions);
    const signedIn = !!session?.user;
    return (
        <div className="flex min-h-screen flex-col bg-white text-slate-900">
            {signedIn ? <Header noSideNav /> : <LandingHeader />}
            <NotFoundContent signedIn={signedIn} />
            <Footer compact={signedIn} />
        </div>
    );
}
