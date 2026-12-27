import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { ageBlockCookie, checkAge, hasAgeBlock, MIN_AGE } from "@/lib/ageGate";
import { ageGateState, deleteTooYoungAccount } from "@/lib/ageGateServer";

// Minimum-age check for accounts made with Google, asked as the first onboarding step (src/lib/ageGate.ts).
//   GET  -> { needed, blocked }
//   POST { birthDate: { year, month, day }, country } -> 200 { ok } | 400 | 403 { underAge } (the account is deleted)

export async function GET(req: Request) {
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    if (!userId) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    try {
        const state = await ageGateState(userId);
        return NextResponse.json({ needed: state.needed, blocked: hasAgeBlock(req.headers.get("cookie")) });
    } catch (e) {
        console.error("age-check GET:", e);
        return NextResponse.json({ message: "Internal server error" }, { status: 500 });
    }
}

export async function POST(req: Request) {
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    if (!userId) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    try {
        const state = await ageGateState(userId);
        if (!state.needed) return NextResponse.json({ ok: true, skipped: true });

        const body = await req.json().catch(() => ({}));
        const blocked = hasAgeBlock(req.headers.get("cookie"));
        const age = blocked
            ? ({ ok: false, reason: "under_age", message: `Sorry, you need to be at least ${MIN_AGE} years old to create a Math Quest account.` } as const)
            : checkAge(body?.birthDate, body?.country);

        if (!age.ok && age.reason === "under_age") {
            await deleteTooYoungAccount(userId);
            const res = NextResponse.json({ message: age.message, underAge: true }, { status: 403 });
            res.headers.append("Set-Cookie", ageBlockCookie(new URL(req.url).protocol === "https:"));
            return res;
        }
        if (!age.ok) return NextResponse.json({ message: age.message }, { status: 400 });

        // Keep the country in the profile; the date of birth is not stored
        const { error } = await supabaseAdmin.schema("next_auth").from("users").update({ country: age.country }).eq("id", userId);
        if (error) console.error("age-check country update:", error.code, error.message);
        return NextResponse.json({ ok: true });
    } catch (e) {
        console.error("age-check POST:", e);
        return NextResponse.json({ message: "Internal server error" }, { status: 500 });
    }
}
