import { NextResponse } from "next/server";
import { db, fail, serverError, currentUser, isAdminNow, textField, deleteComment, mediaBlock } from "@/lib/communityServer";
import { LIMITS, hasWebAddress } from "@/lib/communityShared";

// PATCH  /api/community/comments/:id  { content }  edit (author)
// DELETE /api/community/comments/:id              delete (author or admin); kept as "deleted" while it has replies

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
    try {
        const me = await currentUser();
        if (!me) return fail(401, "Please sign in.");
        const { id } = await params;
        const content = textField((await request.json().catch(() => null))?.content, LIMITS.comment);
        if (!content) return fail(400, `Write a comment (up to ${LIMITS.comment} characters).`);
        if (hasWebAddress(content)) {
            const blocked = await mediaBlock(me.userId, "links");
            if (blocked) return fail(403, blocked);
        }
        const { data: c } = await db.from("community_comments").select("author_id, deleted_at").eq("id", id).maybeSingle();
        if (!c || c.deleted_at) return fail(404, "This comment does not exist.");
        if (c.author_id !== me.userId) return fail(403, "You can edit only your own comments.");
        const { error } = await db.from("community_comments").update({ content, edited_at: new Date().toISOString() }).eq("id", id);
        if (error) throw error;
        return NextResponse.json({ ok: true });
    } catch (e) {
        return serverError("comment edit", e);
    }
}

export async function DELETE(_request: Request, { params }: Params) {
    try {
        const me = await currentUser();
        if (!me) return fail(401, "Please sign in.");
        const { id } = await params;
        const { data: c } = await db.from("community_comments").select("author_id, parent_id, deleted_at").eq("id", id).maybeSingle();
        if (!c || c.deleted_at) return fail(404, "This comment does not exist.");
        if (c.author_id !== me.userId && !(await isAdminNow(me.userId))) return fail(403, "You can delete only your own comments.");

        await deleteComment(id, c.parent_id);
        return NextResponse.json({ ok: true });
    } catch (e) {
        return serverError("comment delete", e);
    }
}
