import { NextResponse } from "next/server";
import { db, fail, serverError, currentUser, authors } from "@/lib/communityServer";
import type { NotificationItem } from "@/lib/communityShared";

// GET  /api/community/notifications           -> { items (newest 30), unread }
// GET  /api/community/notifications?count=1   -> { unread }  (the bell polls this)
// POST /api/community/notifications  { ids?: string[] }  mark as read (all when ids is missing)
// Read messages older than 90 days are removed when the list is opened.

const KEEP_DAYS = 90;

export async function GET(request: Request) {
    try {
        const me = await currentUser();
        if (!me) return fail(401, "Please sign in.");
        const { count: unread } = await db
            .from("community_notifications")
            .select("id", { count: "exact", head: true })
            .eq("user_id", me.userId)
            .is("read_at", null);
        if (new URL(request.url).searchParams.get("count")) return NextResponse.json({ unread: unread ?? 0 });

        const cutoff = new Date(Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000).toISOString();
        await db.from("community_notifications").delete().eq("user_id", me.userId).not("read_at", "is", null).lt("created_at", cutoff);

        const { data, error } = await db
            .from("community_notifications")
            .select("id, kind, post_id, comment_id, actor_id, created_at, read_at")
            .eq("user_id", me.userId)
            .order("created_at", { ascending: false })
            .limit(30);
        if (error) throw error;
        const rows = (data || []) as { id: string; kind: NotificationItem["kind"]; post_id: string | null; comment_id: string | null; actor_id: string | null; created_at: string; read_at: string | null }[];
        const postIds = [...new Set(rows.map((r) => r.post_id).filter((x): x is string => !!x))];
        const [names, posts] = await Promise.all([
            authors(rows.map((r) => r.actor_id || "")),
            postIds.length ? db.from("community_posts").select("id, title").in("id", postIds) : Promise.resolve({ data: [] }),
        ]);
        const titles = new Map(((posts as { data: { id: string; title: string }[] | null }).data || []).map((p) => [p.id, p.title]));
        const items: NotificationItem[] = rows.map((r) => ({
            id: r.id,
            kind: r.kind,
            postId: r.post_id,
            postTitle: (r.post_id && titles.get(r.post_id)) || "a post",
            commentId: r.comment_id,
            actorName: r.kind === "hidden" ? null : r.actor_id ? names.get(r.actor_id)?.name ?? "Member" : null,
            createdAt: r.created_at,
            read: !!r.read_at,
        }));
        return NextResponse.json({ items, unread: unread ?? 0 });
    } catch (e) {
        return serverError("notifications", e);
    }
}

export async function POST(request: Request) {
    try {
        const me = await currentUser();
        if (!me) return fail(401, "Please sign in.");
        const body = await request.json().catch(() => null);
        const ids = Array.isArray(body?.ids) ? (body.ids as unknown[]).filter((x): x is string => typeof x === "string").slice(0, 100) : null;
        let q = db.from("community_notifications").update({ read_at: new Date().toISOString() }).eq("user_id", me.userId).is("read_at", null);
        if (ids) q = q.in("id", ids);
        const { error } = await q;
        if (error) throw error;
        return NextResponse.json({ ok: true });
    } catch (e) {
        return serverError("notifications read", e);
    }
}
