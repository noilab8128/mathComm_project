"use client";

// "Start this ladder" box on a public ladder page. Whether someone is signed in is read in the browser, so the
// ladder page itself can be cached and served without a server function (2026-12-30).
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";

export default function LadderStartButtons({ firstLabel, solveHref, signupHref, signinHref }: {
    firstLabel: string;
    solveHref: string;
    signupHref: string;
    signinHref: string;
}) {
    const signedIn = useSession().status === "authenticated";
    return (
        <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
            <Link href={signedIn ? solveHref : signupHref}>
                <Button className="h-10 gap-2 px-5">
                    {signedIn ? `Open ${firstLabel}` : "Start this ladder, free"} <ArrowRight className="h-4 w-4" />
                </Button>
            </Link>
            {!signedIn && (
                <Link href={signinHref} className="text-xs text-slate-500 underline-offset-4 hover:text-slate-900 hover:underline">
                    Have an account? Sign in
                </Link>
            )}
        </div>
    );
}
