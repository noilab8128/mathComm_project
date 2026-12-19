import { NextResponse } from "next/server";
import { db, fail, serverError, currentUser, notify } from "@/lib/communityServer";
import { isQuestionType } from "@/lib/communityShared";

// POST /api/community/posts/:id/accept  { commentId: string | null }
// The author of a question post marks one comment as the accepted answer (null takes it back).
// The answer must be someone else's comment that is not deleted or hidden. Its author is told.

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
    try {
        const me = await currentUser();
        if (!me) return fail(401, "Please sign in.");
        const { id } = await params;
        const body = await request.json().catch(() => null);
        const commentId = typeof body?.commentId === "string" && body.commentId ? body.commentId : null;

        const { data: post } = await db.from("community_posts").select("author_id, post_type, deleted_at, hidden_at, accepted_comment_id").eq("id", id).maybeSingle();
        if (!post || post.deleted_at) return fail(404, "This post does not exist.");
        if (post.author_id !== me.userId) return fail(403, "Only the person who asked can accept an answer.");
        if (!isQuestionType(post.post_type)) return fail(400, "Only question posts have an accepted answer.");
        if (post.hidden_at) return fail(403, "This post was hidden by a moderator.");

        if (commentId) {
            const { data: c } = await db.from("community_comments").select("post_id, author_id, deleted_at, hidden_at").eq("id", commentId).maybeSingle();
            if (!c || c.post_id !== id || c.deleted_at || c.hidden_at) return fail(400, "That comment cannot be accepted.");
            if (c.author_id === me.userId) return fail(400, "You cannot accept your own comment.");
            const { error } = await db.from("community_posts").update({ accepted_comment_id: commentId }).eq("id", id);
            if (error) throw error;
            if (post.accepted_comment_id !== commentId) {
                await notify([{ userId: c.author_id, kind: "accepted", postId: id, commentId, actorId: me.userId }]);
            }
        } else {
            const { error } = await db.from("community_posts").update({ accepted_comment_id: null }).eq("id", id);
            if (error) throw error;
        }
        return NextResponse.json({ acceptedCommentId: commentId });
    } catch (e) {
        return serverError("accept", e);
    }
}
