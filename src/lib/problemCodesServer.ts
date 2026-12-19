// Server side of the structured problem codes (src/lib/problemCodes.ts): reads the ladder links and the few problem
// columns the codes need. Admin APIs only (service role).
import { supabaseAdmin } from "./supabase-admin";
import { buildStructuredCodes, type CodeLink, type CodeProblem, type StructuredCode } from "./problemCodes";

const PAGE = 1000;

/** Every ladder link (parent → child, sequence order), read in pages */
export async function loadCodeLinks(): Promise<CodeLink[]> {
    const out: CodeLink[] = [];
    for (let from = 0; ; from += PAGE) {
        const { data, error } = await supabaseAdmin.from("problem_hierarchies")
            .select("parent_problem_id, child_problem_id, sequence_order").order("id").range(from, from + PAGE - 1);
        if (error) throw error;
        for (const l of data || []) out.push({ parentId: l.parent_problem_id, childId: l.child_problem_id, sequenceOrder: l.sequence_order });
        if (!data || data.length < PAGE) return out;
    }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const toCodeProblem = (p: any): CodeProblem => ({
    id: p.id, problemNo: p.problem_no ?? null, categoryPath: p.category_path ?? null, source: p.source ?? null, createdAt: p.created_at ?? null,
});

/**
 * Codes for the given problems. `rows` are problem rows that are already loaded (any columns, "*" is fine); the main
 * problems they hang under are read here when they are not among them.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function codesFor(rows: any[], links?: CodeLink[]): Promise<Map<string, StructuredCode>> {
    const allLinks = links ?? await loadCodeLinks();
    const have = new Map<string, CodeProblem>(rows.map((r) => [r.id, toCodeProblem(r)]));

    // Ancestors (main problems) of the rows that were not loaded
    const parentOf = new Map(allLinks.map((l) => [l.childId, l.parentId]));
    const missing = new Set<string>();
    for (const id of have.keys()) {
        let cur = id;
        const seen = new Set([cur]);
        while (parentOf.has(cur) && !seen.has(parentOf.get(cur)!)) {
            cur = parentOf.get(cur)!;
            seen.add(cur);
            if (!have.has(cur)) missing.add(cur);
        }
    }
    const ids = [...missing];
    for (let i = 0; i < ids.length; i += 200) {
        const { data, error } = await supabaseAdmin.from("problems").select("*").in("id", ids.slice(i, i + 200));
        if (error) throw error;
        for (const r of data || []) have.set(r.id, toCodeProblem(r));
    }

    // Step numbers come from the links, so the other steps of a ladder do not need to be loaded
    return buildStructuredCodes([...have.values()], allLinks);
}
