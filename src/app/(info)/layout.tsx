// Shared frame for the info pages (About, FAQ, legal, ladders, …).
// "(info)" is a route group: it does not change the URLs.
// The header and footer depend on whether someone is signed in; that is decided in the browser (PublicFrame), so
// these pages stay static or cached instead of being rendered on the server for every visit (2026-12-30).
import React from "react";
import PublicFrame from "@/components/PublicFrame";

export default function InfoLayout({ children }: { children: React.ReactNode }) {
    return (
        <PublicFrame>
            <main className="flex-1">{children}</main>
        </PublicFrame>
    );
}
