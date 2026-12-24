-- Public ladder page addresses (/ladders/<slug>), 2026-12-24.
--
-- Without this column the address is made from the ladder name ("Coins You Can't Make" -> coins-you-cant-make),
-- so renaming a ladder would change its address and break links and search results.
-- This column fixes each ladder's address once. The code uses it when it is filled and falls back to the name.
-- Run once in Supabase (SQL Editor). Safe to run again: it only fills empty rows.
--
-- New ladders: the address still comes from the name until someone fills ladder_slug (same rule as below).
-- To change an address on purpose, update ladder_slug on the Challenge row (the ladder's top problem).

ALTER TABLE public.problems ADD COLUMN IF NOT EXISTS ladder_slug text;

CREATE UNIQUE INDEX IF NOT EXISTS problems_ladder_slug_key ON public.problems (ladder_slug) WHERE ladder_slug IS NOT NULL;

-- Fill the Challenge rows (problems that have steps) with the same rule as slugify() in src/lib/publicLadders.ts:
-- name without " — Challenge", lower case, apostrophes removed, anything else that is not a-z or 0-9 becomes "-".
-- Two ladders with the same name: the older keeps the plain address, the next gets "-2", then "-3".
WITH roots AS (
    SELECT p.id, p.created_at,
           trim(both '-' from regexp_replace(
               lower(replace(replace(regexp_replace(p.title, '\s*[—–-]\s*(Challenge|Step\s*\d+|Bridge)\y.*$', '', 'i'), '''', ''), '’', '')),
               '[^a-z0-9]+', '-', 'g')) AS base
    FROM public.problems p
    WHERE p.ladder_slug IS NULL
      AND p.id IN (SELECT DISTINCT parent_problem_id FROM public.problem_hierarchies)
), numbered AS (
    SELECT id, base, row_number() OVER (PARTITION BY base ORDER BY created_at, id) AS n FROM roots
)
UPDATE public.problems p
SET ladder_slug = CASE WHEN numbered.n = 1 THEN numbered.base ELSE numbered.base || '-' || numbered.n END
FROM numbered
WHERE p.id = numbered.id;

-- Check: one row per ladder, every address different. Expect "ladders" = "distinct_slugs".
SELECT count(*) AS ladders, count(DISTINCT ladder_slug) AS distinct_slugs
FROM public.problems
WHERE id IN (SELECT DISTINCT parent_problem_id FROM public.problem_hierarchies);
