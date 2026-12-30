import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { rateLimit } from "@/lib/rate-limit";

// POST   /api/user/avatar  form-data "file"  -> { image }   new profile photo for the signed-in user
// DELETE /api/user/avatar                    -> { image: null }  back to the initial letter
// Photos go to the "avatars" bucket (supabase/sql/avatars.sql) as <user id>/<random>.<ext>; the browser crops and
// shrinks them to 512 x 512 first (src/lib/imageUtils.ts squareAvatar), which also drops location data.
// The address is saved in next_auth.users.image, which the header, Settings and Community already show.

const BUCKET = "avatars";
const MAX_BYTES = 1024 * 1024;
const limiter = rateLimit({ windowMs: 10 * 60 * 1000, maxRequests: 10 });

/** The real file type from its first bytes (the name and the browser's type can be wrong) */
function sniff(b: Uint8Array): { ext: string; type: string } | null {
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", type: "image/jpeg" };
    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: "png", type: "image/png" };
    const ascii = (i: number, n: number) => String.fromCharCode(...b.slice(i, i + n));
    if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") return { ext: "webp", type: "image/webp" };
    return null;
}

function publicPrefix(): string {
    return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${BUCKET}/`;
}

/** Our own earlier photo of this user (a Google photo address is left alone) */
function ownPath(image: string | null | undefined, userId: string): string | null {
    if (!image || !image.startsWith(publicPrefix())) return null;
    const path = image.slice(publicPrefix().length);
    return path.startsWith(`${userId}/`) && !path.includes("..") ? path : null;
}

async function currentImage(userId: string): Promise<string | null> {
    const { data, error } = await supabaseAdmin.schema("next_auth").from("users").select("image").eq("id", userId).maybeSingle();
    if (error) throw error;
    return (data as { image?: string | null } | null)?.image ?? null;
}

async function saveImage(userId: string, image: string | null) {
    const { error } = await supabaseAdmin.schema("next_auth").from("users").update({ image }).eq("id", userId);
    if (error) throw error;
}

async function removeOld(path: string | null) {
    if (!path) return;
    const { error } = await supabaseAdmin.storage.from(BUCKET).remove([path]);
    if (error) console.error("Old profile photo not removed:", error.message);
}

export async function POST(request: Request) {
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    if (!userId) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    if (!limiter.check(userId).success) return NextResponse.json({ error: "Too many changes. Please wait a few minutes." }, { status: 429 });
    try {
        const form = await request.formData().catch(() => null);
        const file = form?.get("file");
        if (!(file instanceof Blob)) return NextResponse.json({ error: "Choose a photo." }, { status: 400 });
        if (file.size > MAX_BYTES) return NextResponse.json({ error: "The photo is too large (1 MB at most)." }, { status: 400 });
        const bytes = new Uint8Array(await file.arrayBuffer());
        const kind = sniff(bytes);
        if (!kind) return NextResponse.json({ error: "Use a JPG, PNG or WebP photo." }, { status: 400 });

        const before = await currentImage(userId);
        const path = `${userId}/${randomUUID()}.${kind.ext}`;
        const { error } = await supabaseAdmin.storage.from(BUCKET).upload(path, bytes, { contentType: kind.type, upsert: false });
        if (error) throw error;
        const image = publicPrefix() + path;
        await saveImage(userId, image);
        await removeOld(ownPath(before, userId));
        return NextResponse.json({ image });
    } catch (e) {
        console.error("Profile photo upload:", e instanceof Error ? e.message : e);
        return NextResponse.json({ error: "Could not save the photo. Please try again." }, { status: 500 });
    }
}

export async function DELETE() {
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    if (!userId) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    if (!limiter.check(userId).success) return NextResponse.json({ error: "Too many changes. Please wait a few minutes." }, { status: 429 });
    try {
        const before = await currentImage(userId);
        await saveImage(userId, null);
        await removeOld(ownPath(before, userId));
        return NextResponse.json({ image: null });
    } catch (e) {
        console.error("Profile photo remove:", e instanceof Error ? e.message : e);
        return NextResponse.json({ error: "Could not remove the photo. Please try again." }, { status: 500 });
    }
}
