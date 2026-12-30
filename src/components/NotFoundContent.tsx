"use client";

// Body of the 404 page, shared by src/app/not-found.tsx (with its own header and footer) and
// src/app/(info)/not-found.tsx (inside the info pages' frame, which already has them).
// The links depend on the session, read in the browser so the 404 page stays static (2026-12-30).
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";

export default function NotFoundContent() {
    const signedIn = useSession().status === "authenticated";
    const links = signedIn
        ? { primary: { href: "/dashboard", label: "Go to Home" }, secondary: { href: "/dashboard?page=problems", label: "Browse problems" } }
        : { primary: { href: "/", label: "Go to the home page" }, secondary: { href: "/ladders", label: "Browse ladders" } };

    return (
        <main className="flex flex-1 items-center justify-center px-4 py-20 sm:px-6">
            <div className="max-w-md text-center">
                <p className="tnum font-mono text-sm font-medium text-slate-400">404</p>
                <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
                    Page not found
                </h1>
                <p className="mt-3 text-base leading-relaxed text-slate-500">
                    The page you are looking for does not exist or has moved. Check the address, or pick up from
                    one of these.
                </p>
                <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                    <Button asChild className="h-10 px-5">
                        <Link href={links.primary.href}>{links.primary.label}</Link>
                    </Button>
                    <Button asChild variant="outline" className="h-10 px-5">
                        <Link href={links.secondary.href}>{links.secondary.label}</Link>
                    </Button>
                </div>
            </div>
        </main>
    );
}
