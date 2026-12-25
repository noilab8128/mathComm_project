"use client";
// Shown when a page throws while loading (a server error, a failed read, a bug), instead of Next.js' bare screen.
// It sits inside the root layout, so the session provider is there; "Try again" re-renders the page in place.
import { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
    const { status } = useSession();
    const home = status === "authenticated" ? "/dashboard" : "/";

    useEffect(() => {
        console.error(error);
    }, [error]);

    return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-white px-4 py-20 text-slate-900 sm:px-6">
            <div className="max-w-md text-center">
                <Link href={home} className="inline-flex items-center gap-2" aria-label="Math Quest home">
                    <Image src="/noilab_logo.png" alt="" width={28} height={28} />
                    <span className="font-semibold">Math Quest</span>
                </Link>
                <h1 className="mt-8 font-serif text-3xl font-semibold tracking-tight sm:text-4xl">Something went wrong</h1>
                <p className="mt-3 text-base leading-relaxed text-slate-500">
                    This page could not load. Answers you already submitted are safe. Try again, and if it keeps
                    happening, let us know through the Contact page.
                </p>
                {error.digest && <p className="tnum mt-2 font-mono text-xs text-slate-400">Error code: {error.digest}</p>}
                <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                    <Button className="h-10 px-5" onClick={reset}>
                        Try again
                    </Button>
                    <Button asChild variant="outline" className="h-10 px-5">
                        <Link href={home}>{home === "/" ? "Go to the home page" : "Go to Home"}</Link>
                    </Button>
                    <Button asChild variant="ghost" className="h-10 px-5">
                        <Link href="/contact">Contact</Link>
                    </Button>
                </div>
            </div>
        </div>
    );
}
