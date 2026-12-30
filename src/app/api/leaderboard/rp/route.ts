import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { getLeaderboard, type LeaderPeriod } from "@/lib/leaderboard";

// GET /api/leaderboard/rp?period=week|all&field=<category id>|all  -> LeaderBoard (src/lib/leaderboard.ts)
// Members only: the Community Leaderboard tab. Nicknames, photos, Level, tier, RP and problems solved; no ids.
export async function GET(request: Request) {
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    if (!userId) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    const sp = new URL(request.url).searchParams;
    const period: LeaderPeriod = sp.get("period") === "all" ? "all" : "week";
    const rawField = sp.get("field");
    const field = rawField && /^\d{1,6}$/.test(rawField) ? Number(rawField) : null;
    try {
        return NextResponse.json(await getLeaderboard(period, field, userId), { headers: { "Cache-Control": "private, no-store" } });
    } catch (e) {
        console.error("leaderboard:", e instanceof Error ? e.message : e);
        return NextResponse.json({ error: "Could not load the leaderboard." }, { status: 500 });
    }
}
