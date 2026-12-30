import { NextResponse } from "next/server";
import { db, fail, serverError, currentUser, isAdminNow, authors, solvedAmong, problemsById, readPostBody, deletePost, mediaBlock } from "@/lib/communityServer";
import { hasWebAddress } from "@/lib/communityShared";
import { IMAGE_BUCKET, imageUrl, isPostType, isQuestionType, type PostDetail } from "@/lib/communityShared";

// GET    /api/community/posts/:id   one post (a view counts once per person per day)
// PATCH  /api/community/posts/:id   edit (author)
// DELETE /api/community/posts/:id   delete (author or admin); a post with comments is kept as "deleted"

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
    try {
        const me = await currentUser();
        if (!me) return fail(401, "Please sign in.");
        const { id } = await params;
        const { data: post, error } = await db.from("community_posts").select("*").eq("id", id).maybeSingle();
        if (error) throw error;
        if (!post) return fail(404, "This post does not exist.");
        const isMine = post.author_id === me.userId;
        const hidden = !!post.hidden_at;
        // A hidden post is shown only to its author and to admins
        if (hidden && !isMine && !me.isAdmin) return fail(404, "This post was hidden by a moderator.");

        // One view per person per day; counted while the rest is read
        const countView = async () => {
            const { data: firstView } = await db
                .from("community_post_views")
                .upsert([{ post_id: id, user_id: me.userId }], { onConflict: "post_id,user_id,day", ignoreDuplicates: true })
                .select("post_id");
            if (!firstView || !firstView.length) return post.views || 0;
            const views = (post.views || 0) + 1;
            await db.from("community_posts").update({ views }).eq("id", id);
            return views;
        };

        const [views, names, problems, solved, liked] = await Promise.all([
            countView(),
            authors([post.author_id]),
            problemsById(post.problem_id ? [post.problem_id] : []),
            solvedAmong(me.userId, post.problem_id ? [post.problem_id] : []),
            db.from("community_likes").select("id").eq("post_id", id).eq("user_id", me.userId).maybeSingle(),
        ]);
        const deleted = !!post.deleted_at;
        const postType = isPostType(post.post_type) ? post.post_type : "discussion";
        const detail: PostDetail = {
            id: post.id,
            title: deleted ? "(deleted post)" : post.title,
            content: deleted ? "" : post.content,
            postType,
            tags: post.tags || [],
            problem: post.problem_id ? problems.get(post.problem_id) ?? null : null,
            spoiler: !!post.problem_id && !isMine && !solved.has(post.problem_id),
            images: deleted ? [] : (post.images || []).map((p: string) => ({ path: p, url: imageUrl(p) })),
            authorId: post.author_id,
            authorName: names.get(post.author_id)?.name ?? "Member",
            authorImage: names.get(post.author_id)?.image ?? null,
            createdAt: post.created_at,
            editedAt: post.edited_at,
            views,
            likesCount: post.likes_count || 0,
            commentsCount: post.comments_count || 0,
            isLiked: !!liked.data,
            isMine,
            canDelete: !deleted && (isMine || me.isAdmin),
            deleted,
            solved: !!post.accepted_comment_id,
            hidden,
            acceptedCommentId: post.accepted_comment_id ?? null,
            canAccept: isMine && !deleted && !hidden && isQuestionType(postType),
            canReport: !isMine && !deleted && !hidden,
            canModerate: me.isAdmin,
        };
        return NextResponse.json({ post: detail });
    } catch (e) {
        return serverError("read", e);
    }
}

export async function PATCH(request: Request, { params }: Params) {
    try {
        const me = await currentUser();
        if (!me) return fail(401, "Please sign in.");
        const { id } = await params;
        const { data: post } = await db.from("community_posts").select("author_id, problem_id, images, deleted_at").eq("id", id).maybeSingle();
        if (!post || post.deleted_at) return fail(404, "This post does not exist.");
        if (post.author_id !== me.userId) return fail(403, "You can edit only your own posts.");

        const parsed = await readPostBody(await request.json().catch(() => null), me.userId, post.problem_id);
        if ("error" in parsed) return fail(400, parsed.error as string);
        if (hasWebAddress(`${parsed.row.title}\n${parsed.row.content}`)) {
            const blocked = await mediaBlock(me.userId, "links");
            if (blocked) return fail(403, blocked);
        }

        const { error } = await db.from("community_posts").update({ ...parsed.row, edited_at: new Date().toISOString() }).eq("id", id);
        if (error) throw error;

        // Photos taken out of the post are deleted from storage
        const removed = ((post.images || []) as string[]).filter((p) => !parsed.row!.images.includes(p));
        if (removed.length) await db.storage.from(IMAGE_BUCKET).remove(removed);
        return NextResponse.json({ ok: true });
    } catch (e) {
        return serverError("edit", e);
    }
}

export async function DELETE(_request: Request, { params }: Params) {
    try {
        const me = await currentUser();
        if (!me) return fail(401, "Please sign in.");
        const { id } = await params;
        const { data: post } = await db.from("community_posts").select("author_id, images, deleted_at").eq("id", id).maybeSingle();
        if (!post || post.deleted_at) return fail(404, "This post does not exist.");
        if (post.author_id !== me.userId && !(await isAdminNow(me.userId))) return fail(403, "You can delete only your own posts.");

        await deletePost(id, post.images || []);
        return NextResponse.json({ ok: true });
    } catch (e) {
        return serverError("delete", e);
    }
}
