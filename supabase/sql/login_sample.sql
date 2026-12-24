-- Problems an admin picks for the login page's sample (2026-12-24).
--
-- The login page shows one problem on its left panel, chosen at random each visit:
--   1. among visible problems with show_on_login = true (picked on /admin/problems, "Login page" button), or
--   2. when none is picked, among short visible Challenge problems (src/lib/loginSample.ts).
-- Problems with LaTeX ($…$) or pictures are skipped either way: the login page draws plain text.
--
-- Run once in the Supabase SQL Editor. Safe to run again. Nothing else changes: existing rows get false.
-- Students' reads are unchanged (the same row rules apply; this column only says "may appear on the login page").

ALTER TABLE public.problems
    ADD COLUMN IF NOT EXISTS show_on_login boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.problems.show_on_login IS
    'Picked by an admin to appear at random on the login page (src/lib/loginSample.ts)';

-- Check: the column exists and nothing is picked yet.
SELECT count(*) AS problems, count(*) FILTER (WHERE show_on_login) AS picked_for_login
FROM public.problems;
