-- Reverse and Add (v0.1 ladder): clearer question for Step 3 and the Challenge (2026-12-02). Answers unchanged.
-- Why: the nightly AI check (L2) answered 213 for the Challenge. "Become a palindrome after exactly one step" can be
-- read as "was not a palindrome before"; our answers 53 and 233 count numbers that already are palindromes
-- (2-digit: 49 + 4, 3-digit: 213 + 20). The new wording says so. Source: olympiad/ladders/LADDERS_v0.1.md.
-- Only the question sentence is replaced. Each block stops with an error unless exactly one problem has that title and
-- its text still contains the old sentence, so running the file twice changes nothing (the second run stops).
-- Run in the Supabase SQL Editor after a backup (python3 scripts/backup_supabase.py).
BEGIN;

DO $do$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.problems
   WHERE title = $t$Reverse and Add — Step 3$t$
     AND position($o$How many two-digit numbers become a palindrome after exactly one step?$o$ IN content) > 0;
  IF n <> 1 THEN RAISE EXCEPTION 'Reverse and Add — Step 3: expected one problem with the old sentence, found %', n; END IF;
  UPDATE public.problems
     SET content = replace(content,
           $o$How many two-digit numbers become a palindrome after exactly one step?$o$,
           $n$For how many two-digit numbers n is n plus its reverse a palindrome? Count n even if n itself is a palindrome, such as 22.$n$),
         updated_at = now()
   WHERE title = $t$Reverse and Add — Step 3$t$;
END $do$;

DO $do$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.problems
   WHERE title = $t$Reverse and Add — Challenge$t$
     AND position($o$How many three-digit numbers become a palindrome after exactly one step?$o$ IN content) > 0;
  IF n <> 1 THEN RAISE EXCEPTION 'Reverse and Add — Challenge: expected one problem with the old sentence, found %', n; END IF;
  UPDATE public.problems
     SET content = replace(content,
           $o$How many three-digit numbers become a palindrome after exactly one step?$o$,
           $n$For how many three-digit numbers n is n plus its reverse a palindrome? Count n even if n itself is a palindrome, such as 121. (The reverse of 120 is 21.)$n$),
         updated_at = now()
   WHERE title = $t$Reverse and Add — Challenge$t$;
END $do$;

COMMIT;

-- Check: the two questions as students now see them
SELECT title, content FROM public.problems
 WHERE title IN ('Reverse and Add — Step 3', 'Reverse and Add — Challenge') ORDER BY title;
