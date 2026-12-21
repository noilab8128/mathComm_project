import { createClient } from "@supabase/supabase-js";

/**
 * Whether students can see problems, asked the way students ask: with the public key, so the answer follows the
 * database rule (supabase/sql/problem_visibility.sql) exactly. Server only.
 */
export function publicClient() {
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


/** Every problem id students can see (read a page at a time), or null if that could not be checked. */
export async function allVisibleIds(): Promise<Set<string> | null> {
    const anon = publicClient();
    if (!anon) return null;
    const out = new Set<string>();
    const PAGE = 1000;
    for (let from = 0; ; from += PAGE) {
        const { data, error } = await anon.from("problems").select("id").order("id").range(from, from + PAGE - 1);
        if (error) {
            console.error("Visibility list failed:", error.message);
            return null;
        }
        for (const r of data || []) out.add((r as { id: string }).id);
        if (!data || data.length < PAGE) return out;
    }
}
