import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { db, limits, fail, serverError, currentUser, mediaBlock } from "@/lib/communityServer";
import { IMAGE_BUCKET, LIMITS, imageUrl } from "@/lib/communityShared";

// POST   /api/community/upload  form-data "file"  -> { path, url }   one photo for a post being written
// DELETE /api/community/upload?path=...                             removes a photo taken out before saving
// The browser shrinks photos first (src/lib/imageUtils.ts), which also drops location data.

/** The real file type from its first bytes (the name and the browser's type can be wrong) */
function sniff(b: Uint8Array): { ext: string; type: string } | null {
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", type: "image/jpeg" };
    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: "png", type: "image/png" };
    const ascii = (i: number, n: number) => String.fromCharCode(...b.slice(i, i + n));
    if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") return { ext: "webp", type: "image/webp" };
    return null;
}

export async function POST(request: Request) {
    try {
        const me = await currentUser();
        if (!me) return fail(401, "Please sign in.");
        if (!limits.upload.check(me.userId).success) return fail(429, "Too many photos at once. Please wait a few minutes.");
        const blocked = await mediaBlock(me.userId, "photos");
        if (blocked) return fail(403, blocked);
        const form = await request.formData().catch(() => null);
        const file = form?.get("file");
        if (!(file instanceof Blob)) return fail(400, "Choose a photo.");
        if (file.size > LIMITS.imageBytes) return fail(400, "A photo can be at most 5 MB.");
        const bytes = new Uint8Array(await file.arrayBuffer());
        const kind = sniff(bytes);
        if (!kind) return fail(400, "Use a JPG, PNG or WebP photo.");

        const path = `${me.userId}/${randomUUID()}.${kind.ext}`;
        const { error } = await db.storage.from(IMAGE_BUCKET).upload(path, bytes, { contentType: kind.type, upsert: false });
        if (error) throw error;
        return NextResponse.json({ path, url: imageUrl(path) });
    } catch (e) {
        return serverError("upload", e);
    }
}

export async function DELETE(request: Request) {
    try {
        const me = await currentUser();
        if (!me) return fail(401, "Please sign in.");
        const path = new URL(request.url).searchParams.get("path") || "";
        if (!path.startsWith(`${me.userId}/`) || path.includes("..")) return fail(403, "Not your photo.");
        // A photo already saved in a post is removed by editing the post instead
        const { count } = await db.from("community_posts").select("id", { count: "exact", head: true }).contains("images", [path]);
        if (count) return NextResponse.json({ ok: true, kept: true });
        await db.storage.from(IMAGE_BUCKET).remove([path]);
        return NextResponse.json({ ok: true });
    } catch (e) {
        return serverError("photo delete", e);
    }
}
