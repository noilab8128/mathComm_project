// Structured problem codes for admin screens (decided 2026-12-19), e.g. "AL-B26-0000234-01":
//
//   AL        field of the ladder's main problem (category level 1): AL algebra, GE geometry, AN analysis,
//             NT number theory, CO combinatorics, PS probability & statistics, OP optimization,
//             NA numerical analysis, CR cryptography, GT game theory, XX unknown
//   B         origin: A = MathQuest Ladders v0.1, B = v2, G = generated automatically,
//             X = another source (external or other), M = entered by an admin without a source
//   26        year the main problem was added (Korean time)
//   0000234   the main problem's permanent number (problems.problem_no), 7 digits; every problem of a ladder shares it
//   01        place in the ladder: 00 = the main problem (Challenge, or a single problem), 01-99 = Step 1, Step 2, ...
//
// The code is worked out from the current data, never stored. If a ladder is moved to another field or its steps are
// reordered, the code follows. The permanent identity of a problem stays "P-000235" (problemCode in problemIds.ts).
// Shared by server and browser code: no server-only imports here.

const FIELD_CODES: Record<string, string> = {
    "algebra": "AL",
    "geometry": "GE",
    "analysis": "AN",
    "number theory": "NT",
    "combinatorics & discrete mathematics": "CO",
    "combinatorics": "CO",
    "probability & statistics": "PS",
    "optimization theory": "OP",
    "numerical analysis": "NA",
    "cryptography": "CR",
    "game theory": "GT",
};

export const ORIGIN_SOURCES: Record<string, string> = {
    "mathquest ladders v0.1": "A",
    "mathquest ladders v2": "B",
    "mathquest ladders auto": "G",
};

/** "Algebra > Elementary Algebra > …" → "AL" */
export function fieldCode(categoryPath: string | null | undefined): string {
    const top = (categoryPath || "").split(">")[0].trim().toLowerCase();
    return FIELD_CODES[top] ?? "XX";
}

/** problems.source → one letter */
export function originCode(source: string | null | undefined): string {
    const s = (source || "").trim().toLowerCase();
    if (!s) return "M";
    return ORIGIN_SOURCES[s] ?? "X";
}

/** Two-digit year in Korean time ("26"), or "00" when unknown */
export function yearCode(iso: string | null | undefined): string {
    const t = iso ? new Date(iso).getTime() : NaN;
    if (Number.isNaN(t)) return "00";
    return String(new Date(t + 9 * 60 * 60 * 1000).getUTCFullYear() % 100).padStart(2, "0");
}

export interface CodeProblem {
    id: string;
    problemNo: number | null | undefined;
    categoryPath: string | null | undefined;
    source: string | null | undefined;
    createdAt: string | null | undefined;
}
export interface CodeLink {
    parentId: string;
    childId: string;
    sequenceOrder: number | null | undefined;
}

export interface StructuredCode {
    /** "AL-B26-0000234-01" */
    code: string;
    /** "AL-B26-0000234": the ladder part, shared by every problem of the ladder */
    ladder: string;
    /** 0 for the main problem, 1.. for the steps */
    step: number;
}

/**
 * Codes for every problem in `problems`. Ladders follow the links (parent → children, in sequence order, depth first),
 * the same climbing order the Ladders view shows. A problem whose main problem has no number yet gets no code.
 */
export function buildStructuredCodes(problems: CodeProblem[], links: CodeLink[]): Map<string, StructuredCode> {
    const byId = new Map(problems.map((p) => [p.id, p]));
    const parentOf = new Map<string, string>();
    const children = new Map<string, CodeLink[]>();
    for (const l of links) {
        if (!l.parentId || !l.childId || l.parentId === l.childId) continue;
        parentOf.set(l.childId, l.parentId);
        const list = children.get(l.parentId) || [];
        list.push(l);
        children.set(l.parentId, list);
    }

    const rootOf = (id: string) => {
        let cur = id;
        const seen = new Set([cur]);
        while (parentOf.has(cur) && !seen.has(parentOf.get(cur)!)) {
            cur = parentOf.get(cur)!;
            seen.add(cur);
        }
        return cur;
    };

    const out = new Map<string, StructuredCode>();
    const roots = new Set(problems.map((p) => rootOf(p.id)));
    for (const rootId of roots) {
        const root = byId.get(rootId);
        if (!root?.problemNo) continue;
        const ladder = `${fieldCode(root.categoryPath)}-${originCode(root.source)}${yearCode(root.createdAt)}-${String(root.problemNo).padStart(7, "0")}`;
        out.set(rootId, { code: `${ladder}-00`, ladder, step: 0 });

        // Steps in climbing order, depth first
        let n = 0;
        const seen = new Set([rootId]);
        const walk = (id: string) => {
            const kids = [...(children.get(id) || [])]
                .sort((a, b) => (a.sequenceOrder ?? 999) - (b.sequenceOrder ?? 999) || a.childId.localeCompare(b.childId));
            for (const k of kids) {
                if (seen.has(k.childId)) continue;
                seen.add(k.childId);
                n += 1;
                out.set(k.childId, { code: `${ladder}-${String(n).padStart(2, "0")}`, ladder, step: n });
                walk(k.childId);
            }
        };
        walk(rootId);
    }
    return out;
}

/** The main problem's number in a typed code ("AL-B26-0000234-01", "0000234-01", "AL-B26-234"); null otherwise.
 *  Needs a dash, so a bare number ("238") stays a problem number (parseProblemNo). */
export function parseCodeNumber(text: string): number | null {
    const t = text.trim().toUpperCase();
    if (!t.includes("-") || t.startsWith("P-")) return null;
    const m = t.match(/^(?:[A-Z]{2}-[A-Z]\d{2}-)?(\d{1,12})(?:-\d{2})?$/);
    if (!m) return null;
    const n = Number(m[1]);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
}
