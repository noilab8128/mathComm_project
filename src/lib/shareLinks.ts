// Share buttons for public problem pages (/problems/<number>), 2026-12-30. Browser and server safe.
// Every shared link carries utm_source=<channel>&utm_medium=share, so a visit from it can be counted
// (src/app/api/share/track). No cookie: when that visitor goes on to sign up, the source travels inside the
// return address (…&via=share-<channel>) and onboarding reports the sign-up (src/app/onboarding/page.tsx).

export const SHARE_CHANNELS = ["x", "facebook", "reddit", "whatsapp", "native", "copy", "download", "other"] as const;
export type ShareChannel = (typeof SHARE_CHANNELS)[number];

export function isShareChannel(v: unknown): v is ShareChannel {
    return typeof v === "string" && (SHARE_CHANNELS as readonly string[]).includes(v);
}

/** Absolute address of a problem page, tagged with where it was shared */
export function sharedProblemUrl(origin: string, no: number, channel: ShareChannel): string {
    const sp = new URLSearchParams({ utm_source: channel, utm_medium: "share", utm_campaign: "problem" });
    return `${origin.replace(/\/+$/, "")}/problems/${no}?${sp}`;
}

/** The sentence that goes with the link. Never the answer. */
export function shareText(title: string, solved: boolean): string {
    return solved ? `I solved "${title}" on Math Quest. Can you?` : `Can you solve this? "${title}" on Math Quest`;
}

/** Links for the share menu on a computer (a phone uses its own share sheet) */
export function channelHref(channel: "x" | "facebook" | "reddit" | "whatsapp", url: string, text: string): string {
    const e = encodeURIComponent;
    switch (channel) {
        case "x":
            return `https://x.com/intent/post?text=${e(text)}&url=${e(url)}`;
        case "facebook":
            return `https://www.facebook.com/sharer/sharer.php?u=${e(url)}`;
        case "reddit":
            return `https://www.reddit.com/submit?url=${e(url)}&title=${e(text)}`;
        case "whatsapp":
            return `https://wa.me/?text=${e(`${text} ${url}`)}`;
    }
}

/** The app address that opens a problem after sign-in; `via` marks a visitor who came from a shared link */
export function openProblemPath(problemId: string, via?: ShareChannel | null): string {
    const sp = new URLSearchParams({ page: "problems", open: problemId });
    if (via) sp.set("via", `share-${via}`);
    return `/dashboard?${sp}`;
}

/** Sign-up (or sign-in) first, then that problem. Same as signupHref in src/lib/publicLadders.ts, plus `via`. */
export function authThenOpenPath(problemId: string, mode: "signup" | "signin", via?: ShareChannel | null): string {
    const sp = new URLSearchParams({ next: openProblemPath(problemId, via) });
    if (mode === "signup") sp.set("mode", "signup");
    return `/login?${sp}`;
}

/** The channel of a shared link this page was opened from, or null (reads ?utm_medium=share&utm_source=…) */
export function sharedFrom(search: string): ShareChannel | null {
    const sp = new URLSearchParams(search);
    if (sp.get("utm_medium") !== "share") return null;
    const source = sp.get("utm_source");
    return isShareChannel(source) ? source : "other";
}

/** "share-x" from a return address (…&via=share-x), or null */
export function viaFromNext(next: string | null): ShareChannel | null {
    if (!next) return null;
    const q = next.indexOf("?");
    const via = q < 0 ? null : new URLSearchParams(next.slice(q + 1)).get("via");
    if (!via?.startsWith("share-")) return null;
    const channel = via.slice("share-".length);
    return isShareChannel(channel) ? channel : "other";
}

/** Counts a share or a visit; never blocks or fails the page */
export function trackShare(body: { kind: "share" | "visit" | "signup"; problemId?: string; channel?: string }) {
    try {
        void fetch("/api/share/track", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
            keepalive: true,
        }).catch(() => {});
    } catch {
        // counting is optional
    }
}

// An answer typed on a public problem page before signing in. Kept in this browser until the Problems page
// opens that problem for the signed-in student and puts it in the answer box (src/components/Problems.tsx).
// Not under the "mathquest:draft:" prefix: those drafts are cleared whenever nobody is signed in.
export const PENDING_ANSWER_KEY = "mathquest:pending-answer";
export const PENDING_ANSWER_DAYS = 7;
export interface PendingAnswer {
    problemId: string;
    answer: string;
    at: number;
}
