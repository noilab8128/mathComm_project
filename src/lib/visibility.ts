import { createClient } from "@supabase/supabase-js";

/**
 * Whether students can see problems, asked the way students ask: with the public key, so the answer follows the
 * database rule (supabase/sql/problem_visibility.sql) exactly. Server only.
 */
function publicClient() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    return url && anonKey ? createClient(url, anonKey, { auth: { persistSession: false } }) : null;
}

/** Ids among `ids` that students can see, or null if that could not be checked. */
export async function visibleIds(ids: string[]): Promise<Set<string> | null> {
    if (ids.length === 0) return new Set();
    const anon = publicClient();
    if (!anon) return null;
    const { data, error } = await anon.from("problems").select("id").in("id", ids);
    if (error) {
        console.error("Visibility check failed:", error.message);
        return null;
    }
    return new Set((data || []).map((r: { id: string }) => r.id));
}

/** How many problems students can see, or null if that could not be checked. */
export async function visibleCount(): Promise<number | null> {
    const anon = publicClient();
    if (!anon) return null;
    const { count, error } = await anon.from("problems").select("id", { count: "exact", head: true });
    if (error) {
        console.error("Visibility count failed:", error.message);
        return null;
    }
    return count ?? 0;
}
