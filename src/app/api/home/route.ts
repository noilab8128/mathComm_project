import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { buildHomeFeed } from "@/lib/homeFeed";

/** GET /api/home — the signed-in student's Home page (src/lib/homeFeed.ts, src/lib/homeFeedTypes.ts) */
export async function GET() {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id) return NextResponse.json({ message: "Please sign in." }, { status: 401 });
        return NextResponse.json(await buildHomeFeed(session.user.id, session.user.email));
    } catch (error) {
        console.error("Home feed error:", error);
        return NextResponse.json({ message: "Could not load your home page" }, { status: 500 });
    }
}
