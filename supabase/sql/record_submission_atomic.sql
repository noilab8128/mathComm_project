-- Saving an answer in ONE database step (2026-12-23). Run once in the Supabase SQL Editor. Safe to run twice.
--
-- Why: lib/submissions.ts read user_stats, added the new XP in the app and wrote it back. Two answers arriving at the
-- same moment (two tabs, a script) both read the same old total, so one of the two rewards was lost, and the same
-- problem answered twice at once was rewarded twice in the activity log and in the field rating (test 2026-12-23).
--
-- What this does, all inside one transaction that holds a lock per user (so two answers of one user wait in line):
--   * saves the submission row
--   * XP/RP only for the FIRST correct answer to a problem (later answers and wrong answers give 0, as before)
--   * first-solver bonus: fewer than 3 DIFFERENT users have solved the problem (repeat solves of one user no longer
--     count as extra solvers)
--   * problems_attempted counts problems, not submissions (first answer to a problem only)
--   * the streak counts every answer as activity, also answers to problems already solved
--   * activity log, user_stats (adds to the stored totals) and user_category_stats
-- The numbers (XP, RP with and without bonus, tier table, Korean today/yesterday) come from the app (lib/progression.ts),
-- so the rules stay in one place. Until this script has run, the app keeps using the old way (lib/submissions.ts).
--
-- Only the service key may call it; students (anon/authenticated keys) cannot give themselves points.

CREATE OR REPLACE FUNCTION public.record_submission(
    p_user_id uuid,
    p_problem_id uuid,
    p_submitted_answer text,
    p_grading_result jsonb,
    p_total_score integer,
    p_is_correct boolean,
    p_xp integer,            -- XP for a first correct answer
    p_rp integer,            -- RP for a first correct answer without bonus
    p_rp_bonus integer,      -- RP for a first correct answer with the first-solver bonus
    p_tier_names text[],     -- tier table from lib/progression.ts, lowest first
    p_tier_mins integer[],
    p_today date,            -- Korean date (lib/progression.ts koreanDay)
    p_yesterday date
) RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_category integer;
    v_already boolean := false;
    v_seen boolean := false;
    v_first boolean := false;
    v_xp integer := 0;
    v_rp integer := 0;
    v_stats public.user_stats%ROWTYPE;
    v_streak integer;
    v_total_xp integer;
    v_total_rp integer;
    v_cat_rp integer;
BEGIN
    -- One answer of this user at a time (other users are not blocked)
    PERFORM pg_advisory_xact_lock(hashtextextended('record_submission:' || p_user_id::text, 0));

    IF p_problem_id IS NOT NULL THEN
        SELECT category_level1 INTO v_category FROM public.problems WHERE id = p_problem_id;
        SELECT EXISTS (SELECT 1 FROM public.user_submissions
                       WHERE user_id = p_user_id AND problem_id = p_problem_id AND is_correct) INTO v_already;
        SELECT EXISTS (SELECT 1 FROM public.user_submissions
                       WHERE user_id = p_user_id AND problem_id = p_problem_id) INTO v_seen;
        IF p_is_correct AND NOT v_already THEN
            SELECT COUNT(DISTINCT user_id) < 3 INTO v_first FROM public.user_submissions
            WHERE problem_id = p_problem_id AND is_correct;
        END IF;
    END IF;

    IF p_is_correct AND NOT v_already THEN
        v_xp := p_xp;
        v_rp := CASE WHEN v_first THEN p_rp_bonus ELSE p_rp END;
    END IF;

    INSERT INTO public.user_submissions (user_id, problem_id, submitted_answer, grading_result, total_score, is_correct)
    VALUES (p_user_id, p_problem_id, p_submitted_answer, p_grading_result, p_total_score, p_is_correct);

    IF NOT v_already THEN
        INSERT INTO public.activity_logs (user_id, action_type, problem_id, xp_change, rp_change, description)
        VALUES (p_user_id, CASE WHEN p_is_correct THEN 'SOLVE_CORRECT' ELSE 'SOLVE_INCORRECT' END, p_problem_id,
                v_xp, v_rp, CASE WHEN p_is_correct THEN 'Correct solution submitted' ELSE 'Attempt submitted' END);
    END IF;

    -- user_stats: add to the stored totals (the lock above makes read-and-write safe)
    INSERT INTO public.user_stats (user_id) VALUES (p_user_id) ON CONFLICT (user_id) DO NOTHING;
    SELECT * INTO v_stats FROM public.user_stats WHERE user_id = p_user_id FOR UPDATE;

    v_streak := CASE
        WHEN v_stats.last_activity_date = p_today THEN GREATEST(1, COALESCE(v_stats.current_streak, 0))
        WHEN v_stats.last_activity_date = p_yesterday THEN COALESCE(v_stats.current_streak, 0) + 1
        ELSE 1
    END;
    v_total_xp := COALESCE(v_stats.total_xp, 0) + v_xp;
    v_total_rp := COALESCE(v_stats.ranking_points, 0) + v_rp;

    UPDATE public.user_stats SET
        total_xp = v_total_xp,
        ranking_points = v_total_rp,
        current_level = CASE WHEN v_total_xp <= 0 THEN 1 ELSE floor(sqrt(v_total_xp / 100.0))::int + 1 END,
        tier = COALESCE((SELECT n FROM unnest(p_tier_names, p_tier_mins) AS t(n, m)
                         WHERE m <= v_total_rp ORDER BY m DESC LIMIT 1), p_tier_names[1]),
        problems_attempted = COALESCE(problems_attempted, 0) + CASE WHEN v_seen OR p_problem_id IS NULL THEN 0 ELSE 1 END,
        problems_solved = COALESCE(problems_solved, 0) + CASE WHEN p_is_correct AND NOT v_already THEN 1 ELSE 0 END,
        current_streak = v_streak,
        longest_streak = GREATEST(COALESCE(longest_streak, 0), v_streak),
        last_activity_date = p_today,
        updated_at = now()
    WHERE user_id = p_user_id;

    IF v_category IS NOT NULL AND p_is_correct AND NOT v_already THEN
        INSERT INTO public.user_category_stats (user_id, category_level1_id, ranking_points)
        VALUES (p_user_id, v_category, v_rp)
        ON CONFLICT (user_id, category_level1_id)
        DO UPDATE SET ranking_points = COALESCE(user_category_stats.ranking_points, 0) + EXCLUDED.ranking_points
        RETURNING ranking_points INTO v_cat_rp;

        UPDATE public.user_category_stats SET
            tier = COALESCE((SELECT n FROM unnest(p_tier_names, p_tier_mins) AS t(n, m)
                             WHERE m <= v_cat_rp ORDER BY m DESC LIMIT 1), p_tier_names[1]),
            updated_at = now()
        WHERE user_id = p_user_id AND category_level1_id = v_category;
    END IF;

    RETURN jsonb_build_object('saved', true, 'alreadySolved', v_already, 'xpEarned', v_xp, 'rpEarned', v_rp);
END;
$$;

REVOKE ALL ON FUNCTION public.record_submission(uuid, uuid, text, jsonb, integer, boolean, integer, integer, integer, text[], integer[], date, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_submission(uuid, uuid, text, jsonb, integer, boolean, integer, integer, integer, text[], integer[], date, date) TO service_role;

-- Check: should list the function once, executable by service_role only (not anon/authenticated).
SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_run,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_run,
       has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_can_run
FROM pg_proc p WHERE p.proname = 'record_submission' AND p.pronamespace = 'public'::regnamespace;
