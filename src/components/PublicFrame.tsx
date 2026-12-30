"use client";

// Header and footer around the public pages (info pages, 404). Chosen in the browser from the session, not on the
// server, so these pages can be built once and served from the CDN instead of being rendered for every visit
// (2026-12-30: reading the session on the server made every one of them, and the landing page, wait for a cold
// server function). Signed-in people get the app header and one-line footer; everyone else (and the moment
// before the session is known) the public header and full footer.
import React from "react";
import { useSession } from "next-auth/react";
import LandingHeader from "@/components/LandingHeader";
import Header from "@/components/header";
import Footer from "@/components/footer";

export default function PublicFrame({ children }: { children: React.ReactNode }) {
    const { status } = useSession();
    const signedIn = status === "authenticated";
    return (
        <div className="flex min-h-screen flex-col bg-white text-slate-900">
            {signedIn ? <Header noSideNav /> : <LandingHeader />}
            {children}
            <Footer compact={signedIn} />
        </div>
    );
}
