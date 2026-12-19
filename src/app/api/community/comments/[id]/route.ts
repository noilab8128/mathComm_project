import { NextResponse } from "next/server";
import { db, fail, serverError, currentUser, textField } from "@/lib/communityServer";
import { LIMITS } from "@/lib/communityShared";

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
        if (c.author_id !== me.userId && !me.isAdmin) return fail(403, "You can delete only your own comments.");

        const { count } = await db.from("community_comments").select("id", { count: "exact", head: true }).eq("parent_id", id);
        if (count && count > 0) {
            const { error } = await db.from("community_comments").update({ deleted_at: new Date().toISOString(), content: "" }).eq("id", id);
            if (error) throw error;
        } else {
            const { error } = await db.from("community_comments").delete().eq("id", id);
            if (error) throw error;
            // A deleted first comment whose last reply is now gone has nothing left to show
            if (c.parent_id) {
                const { data: parent } = await db.from("community_comments").select("deleted_at").eq("id", c.parent_id).maybeSingle();
                const { count: left } = await db.from("community_comments").select("id", { count: "exact", head: true }).eq("parent_id", c.parent_id);
                if (parent?.deleted_at && !left) await db.from("community_comments").delete().eq("id", c.parent_id);
            }
        }
        return NextResponse.json({ ok: true });
    } catch (e) {
        return serverError("comment delete", e);
    }
}
