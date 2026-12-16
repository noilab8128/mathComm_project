import { supabaseAdmin } from '@/lib/supabase-admin';
import { escapeLike } from '@/lib/credentials';
import { ladderPart } from '@/lib/verification';
import { visibleIds } from '@/lib/visibility';

// The problems of a ladder ("<ladder> — Step 1" … "<ladder> — Challenge") with their review state. Server only.
// Used by the review detail page (previous / next) and the generation page (review progress per ladder).

export interface LadderMember {
    id: string;
    part: string | null;
    reviewStatus: string | null;
    autoStatus: string | null;
    visible: boolean | null; // null: could not be checked
}

/** Step 1..n, then Bridge, then Challenge (the order a student climbs). */
function partOrder(part: string | null) {
    if (!part) return 9999;
    if (part === 'Bridge') return 9000;
    if (part === 'Challenge') return 9500;
    return Number(part.replace('Step ', '')) || 0;
}

/** Members of each named ladder, in climbing order. Unknown names map to []. */
export async function ladderMembers(ladders: string[]): Promise<Map<string, LadderMember[]>> {
    const names = [...new Set(ladders.filter(Boolean))];
    const out = new Map<string, LadderMember[]>(names.map((n) => [n, []]));
    if (!names.length) return out;

    const found = await Promise.all(names.map(async (ladder) => {
        const { data, error } = await supabaseAdmin.from('problems').select('id, title')
            .ilike('title', `${escapeLike(ladder)} — %`).limit(50);
        if (error) throw error;
        return (data || []).map((p) => ({ id: p.id as string, ...ladderPart(p.title) }))
            .filter((p) => p.ladder?.toLowerCase() === ladder.toLowerCase())
            .map((p) => ({ ...p, ladder }));
    }));
    const all = found.flat();
    if (!all.length) return out;

    const ids = all.map((p) => p.id);
    const [statusRes, visible] = await Promise.all([
        supabaseAdmin.from('problem_verification_status').select('problem_id, review_status, auto_status').in('problem_id', ids),
        visibleIds(ids),
    ]);
    if (statusRes.error) throw statusRes.error;
    const byId = new Map((statusRes.data || []).map((r) => [r.problem_id, r]));

    for (const p of all) {
        out.get(p.ladder)!.push({
            id: p.id,
            part: p.part,
            reviewStatus: byId.get(p.id)?.review_status ?? null,
            autoStatus: byId.get(p.id)?.auto_status ?? null,
            visible: visible ? visible.has(p.id) : null,
        });
    }
    for (const list of out.values()) list.sort((a, b) => partOrder(a.part) - partOrder(b.part));
    return out;
}
