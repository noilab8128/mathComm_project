import { NextResponse } from "next/server";
import { db, limits, fail, serverError, currentUser, authors, textField, notify, mediaBlock } from "@/lib/communityServer";
import { LIMITS, type CommentItem, hasWebAddress } from "@/lib/communityShared";

// GET  /api/community/posts/:id/comments  -> { comments }  (oldest first; replies carry parentId)
// POST /api/community/posts/:id/comments  { content, parentId? }
// Two levels: a reply to a reply is stored under the first comment, with "@name" of the person it answers.
// Hidden comments show as a placeholder, except to their author and admins. A new comment notifies the people it answers.

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
    try {
        const me = await currentUser();
        if (!me) return fail(401, "Please sign in.");
        const { id } = await params;
        // The post check and the comments are read together
        const [{ data: post }, { data, error }] = await Promise.all([
            db.from("community_posts").select("author_id, hidden_at").eq("id", id).maybeSingle(),
            db
                .from("community_comments")
                .select("id, parent_id, content, author_id, reply_to_user_id, created_at, edited_at, deleted_at, hidden_at, likes_count")
                .eq("post_id", id)
                .order("created_at", { ascending: true })
                .limit(1000),
        ]);
        if (!post || (post.hidden_at && post.author_id !== me.userId && !me.isAdmin)) return fail(404, "This post does not exist.");
        if (error) throw error;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const rows = (data || []) as Record<string, any>[];
        const [names, likes] = await Promise.all([
            authors(rows.flatMap((r) => [r.author_id, r.reply_to_user_id])),
            rows.length
                ? db.from("community_comment_likes").select("comment_id").eq("user_id", me.userId).in("comment_id", rows.map((r) => r.id))
                : Promise.resolve({ data: [] }),
        ]);
        const liked = new Set(((likes as { data: { comment_id: string }[] | null }).data || []).map((l) => l.comment_id));
        const comments: CommentItem[] = rows.map((r) => {
            const deleted = !!r.deleted_at;
            const hidden = !deleted && !!r.hidden_at;
            const mine = r.author_id === me.userId;
            const blank = deleted || (hidden && !mine && !me.isAdmin);
            return {
                id: r.id,
                parentId: r.parent_id,
                content: blank ? "" : r.content,
                authorId: blank ? "" : r.author_id,
                authorName: blank ? "" : names.get(r.author_id)?.name ?? "Member",
                authorImage: blank ? null : names.get(r.author_id)?.image ?? null,
                replyToName: r.reply_to_user_id ? names.get(r.reply_to_user_id)?.name ?? null : null,
                createdAt: r.created_at,
                editedAt: r.edited_at,
                deleted,
                likesCount: r.likes_count || 0,
                isLiked: liked.has(r.id),
                isMine: !deleted && mine,
                canDelete: !deleted && (mine || me.isAdmin),
                hidden,
                canReport: !deleted && !hidden && !mine,
            };
        });
        return NextResponse.json({ comments });
    } catch (e) {
        return serverError("comments", e);
    }
}

export async function POST(request: Request, { params }: Params) {
    try {
        const me = await currentUser();
        if (!me) return fail(401, "Please sign in.");
        if (!limits.comment.check(me.userId).success) return fail(429, "You are commenting too fast. Please wait a few minutes.");
        const { id } = await params;
        const body = await request.json().catch(() => null);
        const content = textField(body?.content, LIMITS.comment);
        if (!content) return fail(400, `Write a comment (up to ${LIMITS.comment} characters).`);
        if (hasWebAddress(content)) {
            const blocked = await mediaBlock(me.userId, "links");
            if (blocked) return fail(403, blocked);
        }

        const { data: post } = await db.from("community_posts").select("id, author_id, deleted_at, hidden_at").eq("id", id).maybeSingle();
        if (!post) return fail(404, "This post does not exist.");
        if (post.deleted_at) return fail(403, "This post was deleted; new comments are closed.");
        if (post.hidden_at) return fail(403, "This post was hidden by a moderator; new comments are closed.");

        let parentId: string | null = null;
        let replyTo: string | null = null;
        let threadAuthor: string | null = null;
        if (typeof body?.parentId === "string" && body.parentId) {
            const { data: parent } = await db.from("community_comments").select("id, post_id, parent_id, author_id").eq("id", body.parentId).maybeSingle();
            if (!parent || parent.post_id !== id) return fail(400, "That comment does not exist.");
            parentId = parent.parent_id || parent.id; // never deeper than one reply level
            replyTo = parent.parent_id ? parent.author_id : null; // "@name" only when answering a reply
            if (parent.parent_id) {
                const { data: root } = await db.from("community_comments").select("author_id").eq("id", parent.parent_id).maybeSingle();
                threadAuthor = root?.author_id ?? null;
            } else {
                threadAuthor = parent.author_id;
            }
        }
        const { data, error } = await db
            .from("community_comments")
            .insert([{ post_id: id, author_id: me.userId, content, parent_id: parentId, reply_to_user_id: replyTo }])
            .select("id")
            .single();
        if (error) throw error;
        // Replies tell the people answered first; the post's author hears about every new comment
        await notify([
            { userId: replyTo, kind: "reply", postId: id, commentId: data.id, actorId: me.userId },
            { userId: threadAuthor, kind: "reply", postId: id, commentId: data.id, actorId: me.userId },
            { userId: post.author_id, kind: "comment", postId: id, commentId: data.id, actorId: me.userId },
        ]);
        return NextResponse.json({ id: data.id });
    } catch (e) {
        return serverError("comment", e);
    }
}
