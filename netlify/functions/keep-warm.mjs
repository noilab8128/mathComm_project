// Netlify scheduled function: keeps the site's server function warm (2026-12-30).
//
// After about 5-15 minutes without visits Netlify shuts the server function down, and the next visit waited
// 3-8 seconds while it started again. Asking for /login every 5 minutes keeps one copy running, so signed-in
// pages, the API and the login page answer at normal speed. /login is used because it always runs on the
// server (a new sample problem each visit) and reads the database, so that path is warm too.
//
// Cost: about 8,600 runs of this function a month plus the same number of /login renders, well inside the free
// plan's function limit. Scheduled functions run only on the published site, not on deploy previews.
// To stop it, delete this file (or change the schedule).
export default async function keepWarm() {
    const base = process.env.URL || process.env.NEXT_PUBLIC_SITE_URL; // URL: the site's main address, set by Netlify
    if (!base) {
        console.log("keep-warm: URL is not set");
        return;
    }
    const started = Date.now();
    try {
        const res = await fetch(`${base}/login`, { headers: { "user-agent": "mathquest-keep-warm" }, redirect: "manual" });
        console.log(`keep-warm: /login ${res.status} in ${Date.now() - started} ms`);
    } catch (e) {
        console.log(`keep-warm: failed after ${Date.now() - started} ms:`, e instanceof Error ? e.message : e);
    }
}

export const config = { schedule: "*/5 * * * *" };
