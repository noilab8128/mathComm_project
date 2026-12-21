import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { loadCatalog, sortRows, SORTS, type Sort } from "@/lib/problemCatalog";

/**
 * GET /api/problems — one page of the student Problems list (src/components/Problems.tsx).
 *
 * Query: page, size (10/20/50/100), sort (newest|oldest|easiest|hardest|solved|liked),
 * kind (all|challenge|step), topic, level, status (all|todo|progress|solved; needs a login), q (search).
 * Returns the page's rows without problem text (the problem window reads that), the total after filters,
 * and the topic and level options.
 */
const SIZES = [10, 20, 50, 100];
const KINDS = ["all", "challenge", "step"];
const STATUSES = ["all", "todo", "progress", "solved"];

export async function GET(request: Request) {
    try {
        const sp = new URL(request.url).searchParams;
        const size = SIZES.includes(Number(sp.get("size"))) ? Number(sp.get("size")) : 20;
        const sort: Sort = SORTS.includes(sp.get("sort") as Sort) ? (sp.get("sort") as Sort) : "newest";
        const kind = KINDS.includes(sp.get("kind") ?? "") ? sp.get("kind")! : "all";
        const status = STATUSES.includes(sp.get("status") ?? "") ? sp.get("status")! : "all";
        const topic = sp.get("topic") || "";
        const level = sp.get("level") || "";
        const q = (sp.get("q") || "").trim().toLowerCase().slice(0, 100);

        const session = await getServerSession(authOptions);
        const userId = session?.user?.id;

        const [catalog, progress] = await Promise.all([
            loadCatalog(),
            userId
                ? Promise.all([
                    supabaseAdmin.from("user_submissions").select("problem_id, is_correct").eq("user_id", userId),
                    supabaseAdmin.from("user_starts").select("problem_id").eq("user_id", userId),
                ])
                : null,
        ]);

        const solved = new Set<string>();
        const touched = new Set<string>();
        if (progress) {
            const [subs, starts] = progress;
            for (const s of subs.data || []) {
                touched.add(s.problem_id);
                if (s.is_correct) solved.add(s.problem_id);
            }
            for (const s of starts.data || []) touched.add(s.problem_id);
        }
        const statusOf = (id: string) => (solved.has(id) ? "solved" : touched.has(id) ? "progress" : "todo");

        const filtered = catalog.rows.filter((r) => {
            if (kind === "challenge" && !r.isChallenge) return false;
            if (kind === "step" && (r.isChallenge || r.stepLabel === null)) return false;
            if (topic && r.topic !== topic) return false;
            if (level && r.level !== level) return false;
            if (userId && status !== "all" && statusOf(r.id) !== status) return false;
            if (q && !r.name.toLowerCase().includes(q) && !r.title.toLowerCase().includes(q) && !(r.categoryPath ?? "").toLowerCase().includes(q)) return false;
            return true;
        });

        const total = filtered.length;
        const totalPages = Math.max(1, Math.ceil(total / size));
        const page = Math.min(totalPages, Math.max(1, Math.floor(Number(sp.get("page")) || 1)));
        const rows = sortRows(filtered, sort)
            .slice((page - 1) * size, page * size)
            .map((r) => ({
                id: r.id, name: r.name, title: r.title,
                stepLabel: r.stepLabel, stepPos: r.stepPos, stepTotal: r.stepTotal, isChallenge: r.isChallenge,
                difficulty: r.difficulty, level: r.level, topic: r.topic, categoryPath: r.categoryPath,
                likes: r.likes, solvedBy: r.solvedBy,
                status: userId ? statusOf(r.id) : null,
            }));

        return NextResponse.json({
            rows,
            total,
            all: catalog.rows.length,
            page,
            size,
            totalPages,
            topics: catalog.topics,
            levels: catalog.levels,
        });
    } catch (error) {
        console.error("Problems list error:", error);
        return NextResponse.json({ message: "Could not load problems" }, { status: 500 });
    }
}
