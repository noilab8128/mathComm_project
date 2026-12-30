// Community helpers for the API routes (server only).
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { isAdminRole } from "@/lib/roles";
import { rateLimit } from "@/lib/rate-limit";
import { visibleIds } from "@/lib/visibility";
import { FIELD_TAGS, IMAGE_BUCKET, LIMITS, isPostType, type LinkedProblem, type NotificationItem } from "@/lib/communityShared";
import { COMMUNITY_TRUST_XP } from "@/lib/progression";

export const db = supabaseAdmin;

// Per person, per server instance
export const limits = {
    post: rateLimit({ windowMs: 10 * 60 * 1000, maxRequests: 5 }),
    comment: rateLimit({ windowMs: 10 * 60 * 1000, maxRequests: 30 }),
    upload: rateLimit({ windowMs: 10 * 60 * 1000, maxRequests: 20 }),
    like: rateLimit({ windowMs: 60 * 1000, maxRequests: 60 }),
    report: rateLimit({ windowMs: 10 * 60 * 1000, maxRequests: 10 }),
};

export function fail(status: number, error: string) {
    return NextResponse.json({ error }, { status });
}

/** Logs the real error, sends a plain one */
export function serverError(where: string, e: unknown) {
    console.error(`Community ${where}:`, e instanceof Error ? e.message : e);
    return fail(500, "Something went wrong. Please try again.");
}

/**
 * { userId, isAdmin } of the signed-in user, or null. The role comes from the session, which re-reads it from the
 * database every few minutes (src/lib/auth.ts); this saves a database trip on every Community call (2026-12-20).
 * It only decides what an admin may see. Changing someone else's writing re-checks the database: isAdminNow().
 */
export async function currentUser(): Promise<{ userId: string; isAdmin: boolean } | null> {
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    if (!userId) return null;
    return { userId, isAdmin: isAdminRole(session?.user?.role) };
}

/**
 * Photos and web addresses need COMMUNITY_TRUST_XP (about two solved problems) so a fresh account cannot post
 * advertising (2026-12-30). Admins and reviewers are exempt. Returns null when allowed, else the message to show.
 */
export async function mediaBlock(userId: string, what: "photos" | "links"): Promise<string | null> {
    const [{ data: role }, { data: stats }] = await Promise.all([
        db.from("user_roles").select("role").eq("user_id", userId).maybeSingle(),
        db.from("user_stats").select("total_xp").eq("user_id", userId).maybeSingle(),
    ]);
    const r = (role as { role?: string } | null)?.role;
    if (r === "admin" || r === "reviewer") return null;
    const xp = Number((stats as { total_xp?: number } | null)?.total_xp || 0);
    if (xp >= COMMUNITY_TRUST_XP) return null;
    const thing = what === "photos" ? "Photos" : "Web addresses";
    return `${thing} open up once you have ${COMMUNITY_TRUST_XP} XP (about two solved problems). You have ${xp} XP.`;
}

/** The role in the database right now (for deleting other people's writing) */
export async function isAdminNow(userId: string): Promise<boolean> {
    const { data } = await db.from("user_roles").select("role").eq("user_id", userId).maybeSingle();
    return isAdminRole((data as { role?: string } | null)?.role);
}

/**
 * Display names: the nickname, else "Member". Never the real name (from Google) or the email: other members
 * see these names (2026-12-26, same rule as the leaderboard).
 */
export async function authors(ids: string[]): Promise<Map<string, { name: string; image: string | null }>> {
    const out = new Map<string, { name: string; image: string | null }>();
    const unique = [...new Set(ids.filter(Boolean))];
    if (!unique.length) return out;
    const { data } = await db.schema("next_auth").from("users").select("id, nickname, image").in("id", unique);
    for (const u of (data || []) as { id: string; nickname?: string | null; image?: string }[]) {
        out.set(u.id, { name: u.nickname?.trim() || "Member", image: u.image || null });
    }
    return out;
}

/** Problems among `ids` that the user has answered correctly */
export async function solvedAmong(userId: string | null, ids: string[]): Promise<Set<string>> {
    if (!userId || !ids.length) return new Set();
    const { data } = await db.from("user_submissions").select("problem_id").eq("user_id", userId).eq("is_correct", true).in("problem_id", [...new Set(ids)]);
    return new Set(((data || []) as { problem_id: string }[]).map((r) => r.problem_id));
}

export async function problemsById(ids: string[]): Promise<Map<string, LinkedProblem>> {
    const out = new Map<string, LinkedProblem>();
    const unique = [...new Set(ids.filter(Boolean))];
    if (!unique.length) return out;
    const { data } = await db.from("problems").select("id, title, difficulty, category_path").in("id", unique);
    for (const p of (data || []) as { id: string; title: string; difficulty: number | null; category_path: string | null }[]) {
        out.set(p.id, { id: p.id, title: p.title, difficulty: p.difficulty, category: p.category_path });
    }
    return out;
}

/**
 * Problems the user is solving now: opened (user_starts) but not answered correctly yet, visible to students,
 * newest first, at most 20. Only these can be linked to a new post.
 */
export async function problemsInProgress(userId: string): Promise<LinkedProblem[]> {
    const { data: starts } = await db.from("user_starts").select("problem_id, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(200);
    const ordered: string[] = [];
    for (const s of (starts || []) as { problem_id: string }[]) if (!ordered.includes(s.problem_id)) ordered.push(s.problem_id);
    if (!ordered.length) return [];
    const solved = await solvedAmong(userId, ordered);
    const open = ordered.filter((id) => !solved.has(id));
    const visible = await visibleIds(open);
    const shown = open.filter((id) => !visible || visible.has(id)).slice(0, 20);
    const byId = await problemsById(shown);
    return shown.map((id) => byId.get(id)).filter((p): p is LinkedProblem => !!p);
}

/** Text field from a request body, trimmed and length-checked */
export function textField(v: unknown, max: number): string | null {
    if (typeof v !== "string") return null;
    const t = v.trim();
    return t && t.length <= max ? t : null;
}

/** Checks the fields shared by create and edit; returns the row values or an error message */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function readPostBody(body: any, userId: string, keepProblemId: string | null = null) {
    const title = textField(body?.title, LIMITS.title);
    if (!title) return { error: `Write a title (up to ${LIMITS.title} characters).` };
    const content = textField(body?.content, LIMITS.content);
    if (!content) return { error: `Write the post (up to ${LIMITS.content} characters).` };
    if (!isPostType(body?.postType)) return { error: "Choose a post type." };

    const tags = Array.isArray(body?.tags) ? [...new Set(body.tags as unknown[])].filter((t): t is string => FIELD_TAGS.some((f) => f.key === t)) : [];
    if (tags.length > LIMITS.tags) return { error: `Choose at most ${LIMITS.tags} fields.` };

    const images = Array.isArray(body?.images) ? [...new Set(body.images as unknown[])] : [];
    const pathRe = new RegExp(`^${userId}/[0-9a-f-]{36}\\.(jpg|png|webp)$`);
    if (images.length > LIMITS.images || !images.every((p) => typeof p === "string" && pathRe.test(p))) {
        return { error: `Up to ${LIMITS.images} photos you uploaded.` };
    }

    let problemId: string | null = null;
    if (body?.postType === "problem") {
        const wanted = typeof body?.problemId === "string" ? body.problemId : "";
        if (!wanted) return { error: "Choose the problem you are solving." };
        // A post may keep the problem it already had; a new link must be a problem the user is solving now
        if (wanted !== keepProblemId) {
            const open = await problemsInProgress(userId);
            if (!open.some((p) => p.id === wanted)) return { error: "You can link only a problem you are solving now." };
        }
        problemId = wanted;
    }
    return { row: { title, content, post_type: body.postType, tags, images: images as string[], problem_id: problemId } };
}

// Round 2 (2026-12-20) ---------------------------------------------------------------------------------------

/** Adds "someone answered you" messages; never to the person who acted, one per person. Failures are only logged. */
export async function notify(rows: { userId: string | null | undefined; kind: NotificationItem["kind"]; postId: string; commentId?: string | null; actorId: string | null }[]) {
    const seen = new Set<string>();
    const out = [];
    for (const r of rows) {
        if (!r.userId || r.userId === r.actorId || seen.has(r.userId)) continue;
        seen.add(r.userId);
        out.push({ user_id: r.userId, kind: r.kind, post_id: r.postId, comment_id: r.commentId ?? null, actor_id: r.actorId });
    }
    if (!out.length) return;
    const { error } = await db.from("community_notifications").insert(out);
    if (error) console.error("Community notify:", error.message);
}

/** Deletes a post. One with comments stays as "deleted" so its comments remain readable. Photos are removed. */
export async function deletePost(id: string, images: string[]) {
    const { count } = await db.from("community_comments").select("id", { count: "exact", head: true }).eq("post_id", id);
    if (count && count > 0) {
        const { error } = await db
            .from("community_posts")
            .update({ deleted_at: new Date().toISOString(), title: "(deleted)", content: "", images: [], tags: [] })
            .eq("id", id);
        if (error) throw error;
    } else {
        const { error } = await db.from("community_posts").delete().eq("id", id);
        if (error) throw error;
    }
    if (images.length) await db.storage.from(IMAGE_BUCKET).remove(images);
}

/** Deletes a comment. One with replies stays as "deleted"; an accepted answer stops being accepted. */
export async function deleteComment(id: string, parentId: string | null) {
    await db.from("community_posts").update({ accepted_comment_id: null }).eq("accepted_comment_id", id);
    const { count } = await db.from("community_comments").select("id", { count: "exact", head: true }).eq("parent_id", id);
    if (count && count > 0) {
        const { error } = await db.from("community_comments").update({ deleted_at: new Date().toISOString(), content: "" }).eq("id", id);
        if (error) throw error;
        return;
    }
    const { error } = await db.from("community_comments").delete().eq("id", id);
    if (error) throw error;
    // A deleted first comment whose last reply is now gone has nothing left to show
    if (parentId) {
        const { data: parent } = await db.from("community_comments").select("deleted_at").eq("id", parentId).maybeSingle();
        const { count: left } = await db.from("community_comments").select("id", { count: "exact", head: true }).eq("parent_id", parentId);
        if (parent?.deleted_at && !left) await db.from("community_comments").delete().eq("id", parentId);
    }
}

/** Hides or shows a post or comment; hiding an accepted answer un-accepts it */
export async function setHidden(target: { postId: string; commentId?: string | null }, hidden: boolean, reason: "moderator" | "reports" = "moderator") {
    const values = hidden ? { hidden_at: new Date().toISOString(), hidden_reason: reason } : { hidden_at: null, hidden_reason: null };
    if (target.commentId) {
        const { error } = await db.from("community_comments").update(values).eq("id", target.commentId);
        if (error) throw error;
        if (hidden) await db.from("community_posts").update({ accepted_comment_id: null }).eq("accepted_comment_id", target.commentId);
    } else {
        const { error } = await db.from("community_posts").update(values).eq("id", target.postId);
        if (error) throw error;
    }
}
