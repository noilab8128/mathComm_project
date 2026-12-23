// Shared frame for the info pages (About, FAQ, legal, …).
// "(info)" is a route group: it does not change the URLs.
// Signed-in people reach these pages from the app's footer, so they keep the app's header and one-line footer;
// everyone else gets the public header and the full footer.
import React from "react";
import { getServerSession } from "next-auth";
import LandingHeader from "@/components/LandingHeader";
import Header from "@/components/header";
import Footer from "@/components/footer";
import { authOptions } from "@/lib/auth";

export default async function InfoLayout({ children }: { children: React.ReactNode }) {
    const session = await getServerSession(authOptions);
    const signedIn = !!session?.user;
    return (
        <div className="flex min-h-screen flex-col bg-white text-slate-900">
            {signedIn ? <Header noSideNav /> : <LandingHeader />}
            <main className="flex-1">{children}</main>
            <Footer compact={signedIn} />
        </div>
    );
}
