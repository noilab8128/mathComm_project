import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { db, authors, notify, deletePost, deleteComment, setHidden } from "@/lib/communityServer";
import { LIMITS } from "@/lib/communityShared";

// Admin → Community (2026-12-20). Admins only.
// GET  /api/admin/community?view=open|closed|hidden  -> { summary, items }
//      open/closed: reports grouped by the post or comment they are about; hidden: everything hidden now
// POST /api/admin/community  { action: hide|unhide|delete|dismiss, postId, commentId? }
//      hide: moderator hides it, its open reports are resolved and the author is told
//      unhide: shows it again; dismiss: closes the open reports (and shows it again if reports had hidden it)
//      delete: same rules as the author's delete; open reports are resolved

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

type ReportRow = { id: string; post_id: string; comment_id: string | null; reporter_id: string; reason: string; details: string | null; status: string; created_at: string; resolved_at: string | null };
type PostRow = { id: string; title: string; content: string; author_id: string; created_at: string; hidden_at: string | null; hidden_reason: string | null; deleted_at: string | null };
type CommentRow = { id: string; post_id: string; content: string; author_id: string; created_at: string; hidden_at: string | null; hidden_reason: string | null; deleted_at: string | null };

function excerpt(text: string) {
    const t = String(text || "").replace(/\s+/g, " ").trim();
    return t.length > LIMITS.excerpt ? `${t.slice(0, LIMITS.excerpt)}…` : t;
}

async function count(table: string, filter: (q: any) => any) { // eslint-disable-line @typescript-eslint/no-explicit-any
    const { count: n, error } = await filter(db.from(table).select("*", { count: "exact", head: true }));
    if (error) throw error;
    return n ?? 0;
}

/** Builds one row per post or comment, with its reports */
async function describe(targets: { postId: string; commentId: string | null }[], reports: ReportRow[]) {
    const postIds = [...new Set(targets.map((t) => t.postId))];
    const commentIds = [...new Set(targets.map((t) => t.commentId).filter((x): x is string => !!x))];
    const [postsRes, commentsRes] = await Promise.all([
        postIds.length ? db.from("community_posts").select("id, title, content, author_id, created_at, hidden_at, hidden_reason, deleted_at").in("id", postIds) : Promise.resolve({ data: [] }),
        commentIds.length ? db.from("community_comments").select("id, post_id, content, author_id, created_at, hidden_at, hidden_reason, deleted_at").in("id", commentIds) : Promise.resolve({ data: [] }),
    ]);
    const posts = new Map(((postsRes.data || []) as PostRow[]).map((p) => [p.id, p]));
    const comments = new Map(((commentsRes.data || []) as CommentRow[]).map((c) => [c.id, c]));
    const names = await authors([
        ...[...posts.values()].map((p) => p.author_id),
        ...[...comments.values()].map((c) => c.author_id),
        ...reports.map((r) => r.reporter_id),
    ]);
    const name = (id: string | undefined) => (id ? names.get(id)?.name ?? "Member" : "Member");

    return targets.map((t) => {
        const post = posts.get(t.postId);
        const comment = t.commentId ? comments.get(t.commentId) : undefined;
        const row = comment ?? post;
        const mine = reports.filter((r) => r.post_id === t.postId && (r.comment_id ?? null) === t.commentId);
        return {
            key: `${t.postId}:${t.commentId ?? ""}`,
            kind: t.commentId ? "comment" : "post",
            postId: t.postId,
            commentId: t.commentId,
            postTitle: post?.title ?? "(post removed)",
            text: row ? excerpt(row.content) : "",
            authorName: name(row?.author_id),
            createdAt: row?.created_at ?? null,
            hidden: !!row?.hidden_at,
            hiddenReason: row?.hidden_reason ?? null,
            deleted: !row || !!row.deleted_at,
            openReports: mine.filter((r) => r.status === "open").length,
            reports: mine.map((r) => ({ id: r.id, reason: r.reason, details: r.details, reporter: name(r.reporter_id), status: r.status, createdAt: r.created_at })),
            lastReportAt: mine[0]?.created_at ?? null,
        };
    });
}

export async function GET(request: Request) {
    if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    try {
        const view = new URL(request.url).searchParams.get("view") || "open";
        const since = new Date(Date.now() - WEEK_MS).toISOString();

        const unused = await db.rpc("community_unused_images", { older_than: "1 day" });
        const [openReports, hiddenPosts, hiddenComments, posts7, comments7] = await Promise.all([
            count("community_reports", (q) => q.eq("status", "open")),
            count("community_posts", (q) => q.not("hidden_at", "is", null).is("deleted_at", null)),
            count("community_comments", (q) => q.not("hidden_at", "is", null).is("deleted_at", null)),
            count("community_posts", (q) => q.gte("created_at", since)),
            count("community_comments", (q) => q.gte("created_at", since)),
        ]);
        const summary = { openReports, hiddenPosts, hiddenComments, posts7, comments7, unusedPhotos: unused.error ? null : (unused.data || []).length };

        let items;
        if (view === "hidden") {
            const [hp, hc] = await Promise.all([
                db.from("community_posts").select("id").not("hidden_at", "is", null).is("deleted_at", null).order("hidden_at", { ascending: false }).limit(200),
                db.from("community_comments").select("id, post_id").not("hidden_at", "is", null).is("deleted_at", null).order("hidden_at", { ascending: false }).limit(200),
            ]);
            const targets = [
                ...((hp.data || []) as { id: string }[]).map((p) => ({ postId: p.id, commentId: null })),
                ...((hc.data || []) as { id: string; post_id: string }[]).map((c) => ({ postId: c.post_id, commentId: c.id })),
            ];
            const { data: reps } = targets.length
                ? await db.from("community_reports").select("*").in("post_id", [...new Set(targets.map((t) => t.postId))]).order("created_at", { ascending: false }).limit(2000)
                : { data: [] };
            items = await describe(targets, (reps || []) as ReportRow[]);
        } else {
            let q = db.from("community_reports").select("*").order("created_at", { ascending: false }).limit(500);
            q = view === "closed" ? q.neq("status", "open") : q.eq("status", "open");
            const { data, error } = await q;
            if (error) throw error;
            const reports = (data || []) as ReportRow[];
            const seen = new Set<string>();
            const targets: { postId: string; commentId: string | null }[] = [];
            for (const r of reports) {
                const k = `${r.post_id}:${r.comment_id ?? ""}`;
                if (!seen.has(k)) { seen.add(k); targets.push({ postId: r.post_id, commentId: r.comment_id }); }
            }
            items = await describe(targets, reports);
        }
        return NextResponse.json({ summary, items });
    } catch (e) {
        console.error("Admin community:", e instanceof Error ? e.message : e);
        return NextResponse.json({ error: "Could not load Community moderation." }, { status: 500 });
    }
}

export async function POST(request: Request) {
    const session = await requireAdmin();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    const adminId = (session.user as { id?: string } | undefined)?.id ?? null;
    try {
        const body = await request.json().catch(() => null);
        const action = body?.action as string;
        const postId = typeof body?.postId === "string" ? body.postId : "";
        const commentId = typeof body?.commentId === "string" && body.commentId ? body.commentId : null;
        if (!postId || !["hide", "unhide", "delete", "dismiss"].includes(action)) {
            return NextResponse.json({ error: "Unknown action." }, { status: 400 });
        }

        const { data: target } = commentId
            ? await db.from("community_comments").select("author_id, hidden_reason, deleted_at, parent_id").eq("id", commentId).eq("post_id", postId).maybeSingle()
            : await db.from("community_posts").select("author_id, hidden_reason, deleted_at, images").eq("id", postId).maybeSingle();
        if (!target) return NextResponse.json({ error: "It no longer exists." }, { status: 404 });
        const t = target as { author_id: string; hidden_reason: string | null; deleted_at: string | null; images?: string[]; parent_id?: string | null };

        const closeReports = async (status: "resolved" | "dismissed") => {
            let q = db.from("community_reports").update({ status, resolved_at: new Date().toISOString(), resolved_by: adminId }).eq("post_id", postId).eq("status", "open");
            q = commentId ? q.eq("comment_id", commentId) : q.is("comment_id", null);
            const { error } = await q;
            if (error) throw error;
        };

        if (action === "hide") {
            await setHidden({ postId, commentId }, true, "moderator");
            await closeReports("resolved");
            await notify([{ userId: t.author_id, kind: "hidden", postId, commentId, actorId: adminId }]);
        } else if (action === "unhide") {
            await setHidden({ postId, commentId }, false);
            await closeReports("dismissed");
        } else if (action === "dismiss") {
            await closeReports("dismissed");
            if (t.hidden_reason === "reports") await setHidden({ postId, commentId }, false);
        } else {
            if (!t.deleted_at) {
                await closeReports("resolved");
                if (commentId) await deleteComment(commentId, t.parent_id ?? null);
                else await deletePost(postId, t.images || []);
            }
        }
        return NextResponse.json({ ok: true });
    } catch (e) {
        console.error("Admin community action:", e instanceof Error ? e.message : e);
        return NextResponse.json({ error: "The action failed. Please try again." }, { status: 500 });
    }
}
