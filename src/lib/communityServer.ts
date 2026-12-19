// Community helpers for the API routes (server only).
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { isAdminRole } from "@/lib/roles";
import { rateLimit } from "@/lib/rate-limit";
import { visibleIds } from "@/lib/visibility";
import { FIELD_TAGS, LIMITS, isPostType, type LinkedProblem } from "@/lib/communityShared";

export const db = supabaseAdmin;

// Per person, per server instance
export const limits = {
    post: rateLimit({ windowMs: 10 * 60 * 1000, maxRequests: 5 }),
    comment: rateLimit({ windowMs: 10 * 60 * 1000, maxRequests: 30 }),
    upload: rateLimit({ windowMs: 10 * 60 * 1000, maxRequests: 20 }),
    like: rateLimit({ windowMs: 60 * 1000, maxRequests: 60 }),
};

export function fail(status: number, error: string) {
    return NextResponse.json({ error }, { status });
}

/** Logs the real error, sends a plain one */
export function serverError(where: string, e: unknown) {
    console.error(`Community ${where}:`, e instanceof Error ? e.message : e);
    return fail(500, "Something went wrong. Please try again.");
}

/** { userId, isAdmin } of the signed-in user, or null */
export async function currentUser(): Promise<{ userId: string; isAdmin: boolean } | null> {
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    if (!userId) return null;
    const { data } = await db.from("user_roles").select("role").eq("user_id", userId).maybeSingle();
    return { userId, isAdmin: isAdminRole((data as { role?: string } | null)?.role) };
}

/** Display names: nickname, then name; never the email */
export async function authors(ids: string[]): Promise<Map<string, { name: string; image: string | null }>> {
    const out = new Map<string, { name: string; image: string | null }>();
    const unique = [...new Set(ids.filter(Boolean))];
    if (!unique.length) return out;
    const { data } = await db.schema("next_auth").from("users").select("id, name, nickname, image").in("id", unique);
    for (const u of (data || []) as { id: string; name?: string; nickname?: string; image?: string }[]) {
        out.set(u.id, { name: u.nickname || u.name || "Member", image: u.image || null });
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
