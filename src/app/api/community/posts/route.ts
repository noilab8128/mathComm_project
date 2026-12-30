import { NextResponse } from "next/server";
import { db, limits, fail, serverError, currentUser, authors, solvedAmong, problemsById, readPostBody, mediaBlock } from "@/lib/communityServer";
import { FIELD_TAGS, LIMITS, QUESTION_TYPES, hasWebAddress, isPostType, type PostSummary } from "@/lib/communityShared";

// GET  /api/community/posts?type=&q=&tag=&sort=latest|popular|unanswered|unsolved&page=&pageSize=
//      Hidden posts (moderator or reports) are left out, except for admins.
// POST /api/community/posts  { title, content, postType, tags, problemId, images }

const PAGE_SIZES = [10, 20, 50, 100];

export async function GET(request: Request) {
    try {
        const me = await currentUser();
        if (!me) return fail(401, "Please sign in.");
        const sp = new URL(request.url).searchParams;
        const type = sp.get("type") || "all";
        const tag = sp.get("tag") || "";
        const sort = sp.get("sort") || "latest";
        const q = (sp.get("q") || "").replace(/[,()\\*%]/g, " ").trim().slice(0, 100);
        const pageSize = PAGE_SIZES.includes(Number(sp.get("pageSize"))) ? Number(sp.get("pageSize")) : 20;
        const page = Math.max(1, Math.floor(Number(sp.get("page")) || 1));

        let query = db
            .from("community_posts")
            .select("id, title, content, post_type, tags, problem_id, images, author_id, created_at, edited_at, views, likes_count, comments_count, hidden_at, accepted_comment_id", { count: "exact" })
            .is("deleted_at", null);
        if (!me.isAdmin) query = query.is("hidden_at", null);
        if (isPostType(type)) query = query.eq("post_type", type);
        if (FIELD_TAGS.some((t) => t.key === tag)) query = query.contains("tags", [tag]);
        if (q) query = query.or(`title.ilike.%${q}%,content.ilike.%${q}%`);
        if (sort === "popular") query = query.order("likes_count", { ascending: false }).order("comments_count", { ascending: false });
        if (sort === "unanswered") query = query.eq("comments_count", 0);
        if (sort === "unsolved") query = query.in("post_type", [...QUESTION_TYPES]).is("accepted_comment_id", null);
        query = query.order("created_at", { ascending: false }).range((page - 1) * pageSize, page * pageSize - 1);

        const { data, error, count } = await query;
        if (error) throw error;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const rows = (data || []) as Record<string, any>[];

        const [names, problems, solved, likes] = await Promise.all([
            authors(rows.map((r) => r.author_id)),
            problemsById(rows.map((r) => r.problem_id).filter(Boolean)),
            solvedAmong(me.userId, rows.map((r) => r.problem_id).filter(Boolean)),
            rows.length
                ? db.from("community_likes").select("post_id").eq("user_id", me.userId).in("post_id", rows.map((r) => r.id))
                : Promise.resolve({ data: [] }),
        ]);
        const liked = new Set(((likes as { data: { post_id: string }[] | null }).data || []).map((l) => l.post_id));

        const posts: PostSummary[] = rows.map((r) => {
            const spoiler = !!r.problem_id && r.author_id !== me.userId && !solved.has(r.problem_id);
            const text = String(r.content || "").replace(/\s+/g, " ").trim();
            return {
                id: r.id,
                title: r.title,
                excerpt: spoiler ? "" : text.length > LIMITS.excerpt ? `${text.slice(0, LIMITS.excerpt)}…` : text,
                postType: isPostType(r.post_type) ? r.post_type : "discussion",
                tags: r.tags || [],
                problem: r.problem_id ? problems.get(r.problem_id) ?? null : null,
                spoiler,
                imageCount: (r.images || []).length,
                authorName: names.get(r.author_id)?.name ?? "Member",
                authorImage: names.get(r.author_id)?.image ?? null,
                createdAt: r.created_at,
                editedAt: r.edited_at,
                views: r.views || 0,
                likesCount: r.likes_count || 0,
                commentsCount: r.comments_count || 0,
                isLiked: liked.has(r.id),
                solved: !!r.accepted_comment_id,
                hidden: !!r.hidden_at,
            };
        });
        return NextResponse.json({ posts, total: count ?? posts.length, page, pageSize });
    } catch (e) {
        return serverError("list", e);
    }
}

export async function POST(request: Request) {
    try {
        const me = await currentUser();
        if (!me) return fail(401, "Please sign in.");
        if (!limits.post.check(me.userId).success) return fail(429, "You are posting too fast. Please wait a few minutes.");
        const parsed = await readPostBody(await request.json().catch(() => null), me.userId);
        if ("error" in parsed) return fail(400, parsed.error as string);
        if (hasWebAddress(`${parsed.row.title}\n${parsed.row.content}`)) {
            const blocked = await mediaBlock(me.userId, "links");
            if (blocked) return fail(403, blocked);
        }

        const { data, error } = await db
            .from("community_posts")
            .insert([{ ...parsed.row, category: "discussions", author_id: me.userId }])
            .select("id")
            .single();
        if (error) throw error;
        return NextResponse.json({ id: data.id });
    } catch (e) {
        return serverError("create", e);
    }
}
