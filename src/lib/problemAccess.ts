// Can this user answer this problem? (2026-12-23)
// The answer routes read with the service key, which sees every problem, so before this check a student who knew
// the id of a hidden problem (new, rejected, failed re-check) could answer it and get XP. The visibility rule is
// the database function public.problem_is_visible (supabase/sql/problem_visibility.sql), the same one the public
// read policy uses. Reviewers and admins may answer hidden problems (reviews).

import { supabaseAdmin } from "@/lib/supabase-admin";
import { canReview } from "@/lib/roles";

export async function canAnswerProblem(problemId: string, role: unknown): Promise<boolean> {
  if (canReview(role)) return true;
  const { data, error } = await supabaseAdmin.rpc("problem_is_visible", { pid: problemId });
  if (error) {
    console.error("problem_is_visible failed:", error.message);
    return false; // closed on errors: no hidden problem is answerable by mistake
  }
  return data === true;
}
