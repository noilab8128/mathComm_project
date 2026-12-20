-- Streak backfill (2026-12-20). OPTIONAL, run once in the Supabase SQL Editor.
-- Until 2026-12-20 the streak was never written, so user_stats.current_streak / longest_streak are 0 for everyone.
-- From that date the site counts it on every answer (Korean day). This fills in the past from user_submissions:
--   longest_streak  = longest run of consecutive Korean days with at least one answer
--   current_streak  = the run that ends on the last answer day (the site shows 0 if that day is before yesterday)
--   last_activity_date = the last answer day (Korean date)
-- Safe to run twice: it recomputes from the same rows. It only touches users who have answers and a user_stats row.

WITH days AS (
  SELECT DISTINCT user_id, (created_at AT TIME ZONE 'Asia/Seoul')::date AS d
  FROM public.user_submissions
),
runs AS (
  SELECT user_id, d, d - (ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY d))::int AS grp
  FROM days
),
islands AS (
  SELECT user_id, grp, COUNT(*) AS len, MAX(d) AS last_day
  FROM runs GROUP BY user_id, grp
),
summary AS (
  SELECT user_id,
         MAX(len) AS longest,
         MAX(last_day) AS last_day,
         (ARRAY_AGG(len ORDER BY last_day DESC))[1] AS current_run
  FROM islands GROUP BY user_id
)
UPDATE public.user_stats us
SET current_streak = s.current_run,
    longest_streak = GREATEST(COALESCE(us.longest_streak, 0), s.longest),
    last_activity_date = s.last_day
FROM summary s
WHERE us.user_id = s.user_id;

-- Check
SELECT COUNT(*) AS users_with_stats,
       COUNT(*) FILTER (WHERE longest_streak > 0) AS with_a_streak,
       MAX(longest_streak) AS best_streak
FROM public.user_stats;
