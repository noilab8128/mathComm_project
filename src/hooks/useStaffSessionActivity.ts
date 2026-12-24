"use client";
// Admin and reviewer sessions end after 1 hour without activity (src/lib/sessionPolicy.ts). The server only sees
// activity when the session is checked, and admin pages can stay on one screen for a long time (a long review), so
// real use here (a click, a key, a scroll) checks the session at most every 5 minutes. A tab left open with nobody
// using it sends nothing, so it still ends after an hour. When the session has ended, go to the login page.
import { useEffect } from "react";
import { getSession, useSession } from "next-auth/react";

const CHECK_EVERY_MS = 5 * 60 * 1000;

export function useStaffSessionActivity() {
    const { status } = useSession();

    useEffect(() => {
        if (status === "unauthenticated") window.location.href = "/login";
    }, [status]);

    useEffect(() => {
        let last = Date.now();
        const onActivity = () => {
            const now = Date.now();
            if (now - last < CHECK_EVERY_MS) return;
            last = now;
            getSession().then((s) => {
                if (!s) window.location.href = "/login";
            }).catch(() => {});
        };
        const events = ["pointerdown", "keydown", "scroll", "wheel"] as const;
        for (const e of events) window.addEventListener(e, onActivity, { passive: true, capture: true });
        return () => {
            for (const e of events) window.removeEventListener(e, onActivity, { capture: true });
        };
    }, []);
}
