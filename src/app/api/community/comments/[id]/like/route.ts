import { NextResponse } from "next/server";
import { db, limits, fail, serverError, currentUser } from "@/lib/communityServer";

// POST /api/community/comments/:id/like  -> { liked, likesCount }  (toggles)
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const me = await currentUser();
        if (!me) return fail(401, "Please sign in.");
        if (!limits.like.check(me.userId).success) return fail(429, "Too many likes at once. Please wait a moment.");
        const { id } = await params;
        const { data: c } = await db.from("community_comments").select("id, deleted_at").eq("id", id).maybeSingle();
        if (!c || c.deleted_at) return fail(404, "This comment does not exist.");

        const { data: existing } = await db.from("community_comment_likes").select("id").eq("comment_id", id).eq("user_id", me.userId).maybeSingle();
        if (existing) await db.from("community_comment_likes").delete().eq("id", existing.id);
        else await db.from("community_comment_likes").upsert([{ comment_id: id, user_id: me.userId }], { onConflict: "comment_id,user_id", ignoreDuplicates: true });

        const { data: after } = await db.from("community_comments").select("likes_count").eq("id", id).single();
        return NextResponse.json({ liked: !existing, likesCount: after?.likes_count ?? 0 });
    } catch (e) {
        return serverError("comment like", e);
    }
}
