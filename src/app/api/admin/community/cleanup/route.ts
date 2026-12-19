import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/communityServer";
import { IMAGE_BUCKET } from "@/lib/communityShared";

// POST /api/admin/community/cleanup -> { removed }
// Deletes photos that were uploaded more than a day ago but are in no post (the writer left without saving).
// The list comes from community_unused_images() in supabase/sql/community_round2.sql (server key only).

export async function POST() {
    if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    try {
        const { data, error } = await db.rpc("community_unused_images", { older_than: "1 day" });
        if (error) throw error;
        const names = ((data || []) as { name: string }[]).map((r) => r.name);
        let removed = 0;
        for (let i = 0; i < names.length; i += 100) {
            const chunk = names.slice(i, i + 100);
            const { error: rmError } = await db.storage.from(IMAGE_BUCKET).remove(chunk);
            if (rmError) throw rmError;
            removed += chunk.length;
        }
        return NextResponse.json({ removed });
    } catch (e) {
        console.error("Community photo clean-up:", e instanceof Error ? e.message : e);
        return NextResponse.json({ error: "Could not clean up the photos." }, { status: 500 });
    }
}
