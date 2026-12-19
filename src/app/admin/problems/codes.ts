import { buildStructuredCodes, StructuredCode } from "@/lib/problemCodes";
import { Problem } from "./types";

/**
 * Structured codes ("AL-B26-0000234-01", src/lib/problemCodes.ts) for the problems loaded on the
 * Problems screen, from their categories, sources, dates and ladder links. Shared by the list,
 * the ladder and learning-path views, the editor header and the CSV export so they all agree.
 */
export function adminProblemCodes(problems: Problem[]): Map<string, StructuredCode> {
    return buildStructuredCodes(
        problems.map((p) => ({ id: p.id, problemNo: p.problemNo, categoryPath: p.category, source: p.source, createdAt: p.createdAt })),
        problems
            .filter((p) => p.parentProblemId)
            .map((p) => ({ parentId: p.parentProblemId as string, childId: p.id, sequenceOrder: p.hierarchyInfo?.sequenceOrder })),
    );
}
