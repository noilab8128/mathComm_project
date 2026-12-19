-- Community, round 2 (2026-12-20). Run once in the Supabase SQL Editor (whole file), after community_v2.sql.
-- Safe to run again. Before: python3 scripts/backup_supabase.py
--
-- What it does
--   1. Posts and comments can be hidden by a moderator (or automatically after 3 reports); posts get an accepted answer
--   2. New table community_reports: one report per person per post or comment
--   3. New table community_notifications: "someone answered you" messages shown on the site
--   4. The comment counter leaves out hidden comments
--   5. A server-only function that lists photos no post uses (for the admin clean-up button)
-- Only the server key reads or writes these tables (RLS on, no policies), like the rest of Community.
--
-- Undo: see the block at the end.

-- 1. Hiding and the accepted answer --------------------------------------------------------------------------
ALTER TABLE public.community_posts
    ADD COLUMN IF NOT EXISTS hidden_at           timestamptz,
    ADD COLUMN IF NOT EXISTS hidden_reason       text,
    ADD COLUMN IF NOT EXISTS accepted_comment_id uuid REFERENCES public.community_comments(id) ON DELETE SET NULL;

ALTER TABLE public.community_comments
    ADD COLUMN IF NOT EXISTS hidden_at     timestamptz,
    ADD COLUMN IF NOT EXISTS hidden_reason text;

DO $$ BEGIN
    ALTER TABLE public.community_posts ADD CONSTRAINT community_posts_hidden_reason_check
        CHECK (hidden_reason IS NULL OR hidden_reason IN ('moderator', 'reports'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
    ALTER TABLE public.community_comments ADD CONSTRAINT community_comments_hidden_reason_check
        CHECK (hidden_reason IS NULL OR hidden_reason IN ('moderator', 'reports'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS idx_community_posts_hidden ON public.community_posts(hidden_at) WHERE hidden_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_community_comments_hidden ON public.community_comments(hidden_at) WHERE hidden_at IS NOT NULL;

-- 2. Reports ---------------------------------------------------------------------------------------------------
-- post_id is always the post; comment_id is set when the report is about a comment on it.
CREATE TABLE IF NOT EXISTS public.community_reports (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id     uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
    comment_id  uuid REFERENCES public.community_comments(id) ON DELETE CASCADE,
    reporter_id uuid NOT NULL REFERENCES next_auth.users(id) ON DELETE CASCADE,
    reason      text NOT NULL CHECK (reason IN ('spam', 'abuse', 'spoiler', 'wrong', 'other')),
    details     text CHECK (details IS NULL OR char_length(details) <= 500),
    status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
    created_at  timestamptz NOT NULL DEFAULT now(),
    resolved_at timestamptz,
    resolved_by uuid REFERENCES next_auth.users(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_community_reports_post ON public.community_reports(reporter_id, post_id) WHERE comment_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_community_reports_comment ON public.community_reports(reporter_id, comment_id) WHERE comment_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_community_reports_open ON public.community_reports(status, created_at DESC);
ALTER TABLE public.community_reports ENABLE ROW LEVEL SECURITY;

-- 3. Notifications ---------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.community_notifications (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    uuid NOT NULL REFERENCES next_auth.users(id) ON DELETE CASCADE,
    kind       text NOT NULL CHECK (kind IN ('comment', 'reply', 'accepted', 'hidden')),
    post_id    uuid REFERENCES public.community_posts(id) ON DELETE CASCADE,
    comment_id uuid REFERENCES public.community_comments(id) ON DELETE CASCADE,
    actor_id   uuid REFERENCES next_auth.users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    read_at    timestamptz
);
CREATE INDEX IF NOT EXISTS idx_community_notifications_user ON public.community_notifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_community_notifications_unread ON public.community_notifications(user_id) WHERE read_at IS NULL;
ALTER TABLE public.community_notifications ENABLE ROW LEVEL SECURITY;

-- 4. Comment counter: deleted and hidden comments do not count ------------------------------------------------
CREATE OR REPLACE FUNCTION public.community_count_comments() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    UPDATE public.community_posts SET comments_count = (
        SELECT count(*) FROM public.community_comments
        WHERE post_id = COALESCE(NEW.post_id, OLD.post_id) AND deleted_at IS NULL AND hidden_at IS NULL)
    WHERE id = COALESCE(NEW.post_id, OLD.post_id);
    RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS trg_community_comments_count ON public.community_comments;
CREATE TRIGGER trg_community_comments_count AFTER INSERT OR DELETE OR UPDATE OF deleted_at, hidden_at ON public.community_comments
    FOR EACH ROW EXECUTE FUNCTION public.community_count_comments();

UPDATE public.community_posts p SET comments_count = (
    SELECT count(*) FROM public.community_comments c WHERE c.post_id = p.id AND c.deleted_at IS NULL AND c.hidden_at IS NULL);

-- 5. Photos no post uses (uploaded, then the post was never saved). Server key only. -----------------------------
CREATE OR REPLACE FUNCTION public.community_unused_images(older_than interval DEFAULT interval '1 day')
RETURNS TABLE (name text, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, storage AS $$
    SELECT o.name, o.created_at
    FROM storage.objects o
    WHERE o.bucket_id = 'community-images'
      AND o.created_at < now() - older_than
      AND NOT EXISTS (SELECT 1 FROM public.community_posts p WHERE o.name = ANY (p.images))
    ORDER BY o.created_at
    LIMIT 1000;
$$;
REVOKE ALL ON FUNCTION public.community_unused_images(interval) FROM PUBLIC;
DO $$ BEGIN
    REVOKE ALL ON FUNCTION public.community_unused_images(interval) FROM anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.community_unused_images(interval) TO service_role;
EXCEPTION WHEN undefined_object THEN NULL; END $$;

-- Check: the new columns and tables, then the policies (only "service_role" ones, none for anyone else)
SELECT 'reports' AS t, count(*) AS rows FROM public.community_reports
UNION ALL SELECT 'notifications', count(*) FROM public.community_notifications
UNION ALL SELECT 'hidden posts', count(*) FROM public.community_posts WHERE hidden_at IS NOT NULL;
SELECT tablename, policyname, roles FROM pg_policies WHERE schemaname = 'public' AND tablename LIKE 'community%' ORDER BY 1, 2;

-- Undo -----------------------------------------------------------------------------------------------------------
-- DROP FUNCTION IF EXISTS public.community_unused_images(interval);
-- DROP TABLE IF EXISTS public.community_notifications, public.community_reports;
-- (the added columns can stay; round 1 code ignores them. The counter function from community_v2.sql can be run again.)
