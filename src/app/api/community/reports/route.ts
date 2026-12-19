import { NextResponse } from "next/server";
import { db, limits, fail, serverError, currentUser, setHidden } from "@/lib/communityServer";
import { AUTO_HIDE_REPORTS, LIMITS, isReportReason } from "@/lib/communityShared";

// POST /api/community/reports  { postId, commentId?, reason, details? }
// One report per person per post or comment. Open reports from AUTO_HIDE_REPORTS different people hide it until an
// admin looks at it (Admin → Community). You cannot report your own writing.

export async function POST(request: Request) {
    try {
        const me = await currentUser();
        if (!me) return fail(401, "Please sign in.");
        if (!limits.report.check(me.userId).success) return fail(429, "Too many reports at once. Please wait a few minutes.");
        const body = await request.json().catch(() => null);
        const postId = typeof body?.postId === "string" ? body.postId : "";
        const commentId = typeof body?.commentId === "string" && body.commentId ? body.commentId : null;
        if (!postId) return fail(400, "Nothing to report.");
        if (!isReportReason(body?.reason)) return fail(400, "Choose a reason.");
        const details = typeof body?.details === "string" ? body.details.trim().slice(0, LIMITS.reportDetails) || null : null;

        const { data: post } = await db.from("community_posts").select("author_id, deleted_at, hidden_at").eq("id", postId).maybeSingle();
        if (!post || post.deleted_at) return fail(404, "This post does not exist.");
        let authorId = post.author_id as string;
        let alreadyHidden = !!post.hidden_at;
        if (commentId) {
            const { data: c } = await db.from("community_comments").select("post_id, author_id, deleted_at, hidden_at").eq("id", commentId).maybeSingle();
            if (!c || c.post_id !== postId || c.deleted_at) return fail(404, "This comment does not exist.");
            authorId = c.author_id;
            alreadyHidden = !!c.hidden_at;
        }
        if (authorId === me.userId) return fail(400, "You cannot report your own writing.");

        const { error } = await db.from("community_reports").insert([{ post_id: postId, comment_id: commentId, reporter_id: me.userId, reason: body.reason, details }]);
        if (error) {
            if (error.code === "23505") return fail(409, "You already reported this. Thank you.");
            throw error;
        }

        // Enough people reported it: hide it until an admin decides
        if (!alreadyHidden) {
            let q = db.from("community_reports").select("reporter_id").eq("post_id", postId).eq("status", "open");
            q = commentId ? q.eq("comment_id", commentId) : q.is("comment_id", null);
            const { data: open } = await q;
            const people = new Set(((open || []) as { reporter_id: string }[]).map((r) => r.reporter_id));
            if (people.size >= AUTO_HIDE_REPORTS) await setHidden({ postId, commentId }, true, "reports");
        }
        return NextResponse.json({ ok: true });
    } catch (e) {
        return serverError("report", e);
    }
}
