/**
 * Where to go after signing in, signing up or finishing onboarding (2026-12-24).
 * A public ladder page sends people to /login?next=/dashboard?page=problems&open=<id> so they land on that problem.
 * Only app pages under /dashboard are accepted, so a link can never send someone to another site.
 */
export function safeNext(raw: string | null | undefined): string | null {
    if (!raw) return null;
    if (raw !== "/dashboard" && !raw.startsWith("/dashboard?") && !raw.startsWith("/dashboard/")) return null;
    if (raw.includes("\\") || raw.includes("//")) return null;
    return raw;
}
