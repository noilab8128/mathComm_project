import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { buildSkillTreeFeed } from "@/lib/skillTreeFeed";

/** GET /api/skill-tree — the signed-in student's skill tree data (src/lib/skillTreeFeed.ts) */
export async function GET() {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id) return NextResponse.json({ message: "Please sign in." }, { status: 401 });
        return NextResponse.json(await buildSkillTreeFeed(session.user.id, session.user.email));
    } catch (error) {
        console.error("Skill tree error:", error);
        return NextResponse.json({ message: "Could not load your skill tree" }, { status: 500 });
    }
}
