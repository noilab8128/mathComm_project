/**
 * How long a sign-in lasts (2026-12-24, security checklist 4.9–4.11).
 *
 * Before: the session lasted 7 days from the last visit and was renewed on every visit, so it never ended.
 * Now every session also has an overall limit counted from the moment of signing in:
 *
 *   student, "Keep me signed in" on (default)   7 days without a visit, and at most 30 days      (NIST 800-63B-4 AAL1)
 *   student, "Keep me signed in" off             at most 12 hours (shared computers)
 *   admin or reviewer                            1 hour without activity, and at most 24 hours   (NIST 800-63B-4 AAL2)
 *
 * The 7 days without a visit is NextAuth's maxAge (src/lib/auth.ts). The rest is checked in the jwt() callback
 * (the session ends there) and in src/middleware.ts (pages send an expired session to /login).
 * Shared by the server, the middleware and the login page: no server-only imports here.
 */
import { canReview } from "@/lib/roles";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export const SESSION_LIMITS = {
    /** NextAuth maxAge: the session ends after this long without a visit */
    idleSeconds: 7 * 24 * 60 * 60,
    studentKeepMs: 30 * DAY,
    studentShortMs: 12 * HOUR,
    staffOverallMs: 24 * HOUR,
    staffIdleMs: 1 * HOUR,
};

/** Cookie the login page sets just before signing in: "1" keep me signed in, "0" shared computer. */
export const KEEP_SIGNED_IN_COOKIE = "mq_keep_signed_in";

/** The parts of the session token this needs (see the jwt() callback in src/lib/auth.ts). */
export interface SessionClock {
    role?: unknown;
    /** When the user signed in (ms) */
    authTime?: unknown;
    /** false when "Keep me signed in" was off */
    keep?: unknown;
    /** Last time the session was checked (ms); used for the admin and reviewer inactivity limit */
    lastSeen?: unknown;
}

/** Whether the session has run out. Tokens from before 2026-12-24 have no authTime yet and are not ended here. */
export function sessionExpired(raw: Record<string, unknown> | null | undefined, now = Date.now()): boolean {
    const token = raw as SessionClock | null | undefined;
    if (!token || typeof token.authTime !== "number") return false;
    const age = now - token.authTime;
    if (canReview(token.role)) {
        if (age > SESSION_LIMITS.staffOverallMs) return true;
        return typeof token.lastSeen === "number" && now - token.lastSeen > SESSION_LIMITS.staffIdleMs;
    }
    return age > (token.keep === false ? SESSION_LIMITS.studentShortMs : SESSION_LIMITS.studentKeepMs);
}
