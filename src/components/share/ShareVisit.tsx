"use client";

// Counts a visit that came from a shared link (?utm_medium=share&utm_source=<channel>), once per page view.
// Nothing is stored on the visitor's device (src/app/api/share/track).
import { useEffect } from "react";
import { sharedFrom, trackShare } from "@/lib/shareLinks";

export default function ShareVisit({ problemId }: { problemId: string }) {
    useEffect(() => {
        const channel = sharedFrom(window.location.search);
        if (channel) trackShare({ kind: "visit", problemId, channel });
    }, [problemId]);
    return null;
}
