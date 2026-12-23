import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { CATEGORIES_DATA } from "@/lib/categories";

const FIELD_NAMES = new Set(CATEGORIES_DATA.filter((c) => c.level === 1).map((c) => c.name));

/**
 * PUT /api/user/interests  { interested_categories: string[] }
 * Replaces the student's own fields of interest ("My fields" on the Skill Tree page). Only level-1 category names
 * are accepted. The Home page's recommendations read the same list (src/lib/homeFeed.ts).
 */
export async function PUT(req: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.email) return NextResponse.json({ message: "Please sign in." }, { status: 401 });

        const body = await req.json().catch(() => null);
        const list = body?.interested_categories;
        if (!Array.isArray(list) || list.length > FIELD_NAMES.size || !list.every((n) => typeof n === "string" && FIELD_NAMES.has(n))) {
            return NextResponse.json({ message: "interested_categories must be a list of field names" }, { status: 400 });
        }
        const interested = [...new Set(list as string[])];

        const { error } = await supabaseAdmin
            .schema("next_auth")
            .from("users")
            .update({ interested_categories: interested })
            .eq("email", session.user.email);
        if (error) throw new Error(error.message);
        return NextResponse.json({ interested_categories: interested });
    } catch (error) {
        console.error("Interests PUT error:", error);
        return NextResponse.json({ message: "Could not save your fields" }, { status: 500 });
    }
}
