import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { rateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/credentials";
import { isShareChannel } from "@/lib/shareLinks";

// POST /api/share/track  { kind: "share" | "visit" | "signup", problemId?, channel? }  -> { ok }
// Counts sharing for the admin Overview (table share_events, supabase/sql/share_events.sql). No cookie and
// nothing stored on the visitor's device:
//  - share:  a Share button was used. The sharer's id is kept when signed in.
//  - visit:  a shared link was opened (/problems/<no>?utm_medium=share). Never a user id.
//  - signup: sent by onboarding when the return address says the visitor came from a shared link
//            (…&via=share-<channel>, src/lib/shareLinks.ts). Signed-in only; one per member (unique index).
// Always answers { ok: true } quickly: counting must never get in the way of the page.

const limiter = rateLimit({ windowMs: 10 * 60 * 1000, maxRequests: 60 });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ok = () => NextResponse.json({ ok: true });

async function record(row: { kind: string; channel: string; problem_id: string | null; user_id?: string | null }) {
    const { error } = await supabaseAdmin.from("share_events").insert(row);
    // 23505: a second sign-up for the same member (unique index), expected
    if (error && error.code !== "23505") console.error("share track:", error.message);
}

export async function POST(request: Request) {
    try {
        const ip = getClientIp(await headers());
        if (!limiter.check(`share:${ip}`).success) return ok();
        const body = (await request.json().catch(() => null)) as { kind?: unknown; problemId?: unknown; channel?: unknown } | null;
        if (!body) return ok();
        const kind = body.kind;
        const problemId = typeof body.problemId === "string" && UUID.test(body.problemId) ? body.problemId : null;
        const channel = isShareChannel(body.channel) ? body.channel : "other";

        if (kind === "visit") {
            await record({ kind, channel, problem_id: problemId });
        } else if (kind === "share" || kind === "signup") {
            const session = await getServerSession(authOptions);
            const userId = session?.user?.id ?? null;
            if (kind === "signup" && !userId) return ok();
            await record({ kind, channel, problem_id: problemId, user_id: userId });
        }
        return ok();
    } catch (e) {
        console.error("share track:", e instanceof Error ? e.message : e);
        return ok();
    }
}
