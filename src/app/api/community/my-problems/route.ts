import { NextResponse } from "next/server";
import { fail, serverError, currentUser, problemsInProgress } from "@/lib/communityServer";

// GET /api/community/my-problems -> { problems }: the problems the user is solving now (opened, not solved yet),
// the only ones a "Site problem" post can link.
export async function GET() {
    try {
        const me = await currentUser();
        if (!me) return fail(401, "Please sign in.");
        return NextResponse.json({ problems: await problemsInProgress(me.userId) });
    } catch (e) {
        return serverError("my problems", e);
    }
}
