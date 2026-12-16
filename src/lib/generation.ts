/**
 * Problem generation every two weeks (docs/PROBLEM_GENERATION.md §10): the GitHub Actions workflow that turns new Drive papers
 * into idea cards and idea cards into ladders. Its on/off switch and run button are on /admin/generation and use the
 * same GitHub settings as the automatic checks (src/lib/githubActions.ts: GITHUB_DISPATCH_TOKEN).
 */

export const GENERATION_WORKFLOW = {
    file: "generate-problems.yml",
    name: "Problem creation (3 ladders)",
    schedule: "1st and 15th of each month, 09:00 KST",
} as const;

/** Branch the workflow runs from when started by hand (scheduled runs always use the default branch). */
export const GENERATION_REF = "main";

export type GenerationRunRow = {
    id: string;
    started_at: string;
    finished_at: string | null;
    status: "running" | "ok" | "partial" | "failed";
    trigger: string | null;
    dry_run: boolean;
    files_found: number;
    files_new: number;
    files_processed: number;
    cards_added: number;
    ladders_made: number;
    ladders_failed: number;
    cost_usd: number;
    github_run_url: string | null;
    note: string | null;
};

export type GeneratedLadderRow = {
    id: string;
    ladder_key: string;
    name: string | null;
    source_ref: string | null;
    status: "uploaded" | "draft" | "failed_checks" | "failed_upload" | "removed";
    root_problem_id: string | null;
    cost_usd: number;
    created_at: string;
    errors: string[] | null;
    warnings: string[] | null;
    /** Review progress of an uploaded ladder (GET /api/admin/generation); null for drafts and failures. */
    review?: { problems: number; approved: number; waiting: number; flagged: number; visible: number } | null;
};
