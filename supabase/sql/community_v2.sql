-- Community, round 1 (2026-12-19). Run once in the Supabase SQL Editor (whole file). Safe to run again.
-- Before: python3 scripts/backup_supabase.py
--
-- What it does
--   1. Posts: post type, linked problem, field tags, photos, edited/deleted times, like and comment counters
--   2. Comments: edited/deleted times, the person a reply answers (@name), like counter
--   3. New tables: comment likes, post views (one per person per day)
--   4. Triggers that keep the counters right
--   5. Storage bucket "community-images" (public read, 5 MB, JPG/PNG/WebP; uploads only through the site's server)
--   6. Closes the "anyone can read" policies: the site reads with the server key, the public key reads nothing
--
-- Undo (in this order): see the block at the end.

-- 1. Posts -----------------------------------------------------------------------------------------------
ALTER TABLE public.community_posts
    ADD COLUMN IF NOT EXISTS post_type      text        NOT NULL DEFAULT 'discussion',
    ADD COLUMN IF NOT EXISTS problem_id     uuid        REFERENCES public.problems(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS tags           text[]      NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS images         text[]      NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS edited_at      timestamptz,
    ADD COLUMN IF NOT EXISTS deleted_at     timestamptz,
    ADD COLUMN IF NOT EXISTS likes_count    integer     NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS comments_count integer     NOT NULL DEFAULT 0;

DO $$ BEGIN
    ALTER TABLE public.community_posts ADD CONSTRAINT community_posts_type_check
        CHECK (post_type IN ('problem', 'external', 'concept', 'discussion'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- The old tabs become types: Theory Q&A -> concept; Problem Discussions and Peer Review -> discussion
UPDATE public.community_posts SET post_type = 'concept' WHERE category = 'theory' AND post_type = 'discussion';

CREATE INDEX IF NOT EXISTS idx_community_posts_type_created ON public.community_posts(post_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_community_posts_problem ON public.community_posts(problem_id);
CREATE INDEX IF NOT EXISTS idx_community_posts_tags ON public.community_posts USING gin(tags);

-- 2. Comments --------------------------------------------------------------------------------------------
ALTER TABLE public.community_comments
    ADD COLUMN IF NOT EXISTS reply_to_user_id uuid REFERENCES next_auth.users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS edited_at        timestamptz,
    ADD COLUMN IF NOT EXISTS deleted_at       timestamptz,
    ADD COLUMN IF NOT EXISTS likes_count      integer NOT NULL DEFAULT 0;

-- 3. New tables ------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.community_comment_likes (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    comment_id uuid NOT NULL REFERENCES public.community_comments(id) ON DELETE CASCADE,
    user_id    uuid NOT NULL REFERENCES next_auth.users(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (comment_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_community_comment_likes_comment ON public.community_comment_likes(comment_id);

CREATE TABLE IF NOT EXISTS public.community_post_views (
    post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES next_auth.users(id) ON DELETE CASCADE,
    day     date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Seoul')::date,
    PRIMARY KEY (post_id, user_id, day)
);

ALTER TABLE public.community_comment_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_post_views    ENABLE ROW LEVEL SECURITY;

-- 4. Counters --------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.community_count_post_likes() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    UPDATE public.community_posts SET likes_count = (SELECT count(*) FROM public.community_likes WHERE post_id = COALESCE(NEW.post_id, OLD.post_id))
    WHERE id = COALESCE(NEW.post_id, OLD.post_id);
    RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.community_count_comments() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    UPDATE public.community_posts SET comments_count = (
        SELECT count(*) FROM public.community_comments WHERE post_id = COALESCE(NEW.post_id, OLD.post_id) AND deleted_at IS NULL)
    WHERE id = COALESCE(NEW.post_id, OLD.post_id);
    RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.community_count_comment_likes() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    UPDATE public.community_comments SET likes_count = (SELECT count(*) FROM public.community_comment_likes WHERE comment_id = COALESCE(NEW.comment_id, OLD.comment_id))
    WHERE id = COALESCE(NEW.comment_id, OLD.comment_id);
    RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS trg_community_post_likes ON public.community_likes;
CREATE TRIGGER trg_community_post_likes AFTER INSERT OR DELETE ON public.community_likes
    FOR EACH ROW EXECUTE FUNCTION public.community_count_post_likes();

DROP TRIGGER IF EXISTS trg_community_comments_count ON public.community_comments;
CREATE TRIGGER trg_community_comments_count AFTER INSERT OR DELETE OR UPDATE OF deleted_at ON public.community_comments
    FOR EACH ROW EXECUTE FUNCTION public.community_count_comments();

DROP TRIGGER IF EXISTS trg_community_comment_likes ON public.community_comment_likes;
CREATE TRIGGER trg_community_comment_likes AFTER INSERT OR DELETE ON public.community_comment_likes
    FOR EACH ROW EXECUTE FUNCTION public.community_count_comment_likes();

-- Counters for the rows that already exist
UPDATE public.community_posts p SET
    likes_count    = (SELECT count(*) FROM public.community_likes l WHERE l.post_id = p.id),
    comments_count = (SELECT count(*) FROM public.community_comments c WHERE c.post_id = p.id AND c.deleted_at IS NULL);

-- 5. Photo storage ---------------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('community-images', 'community-images', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];
-- No storage policies are added: the public can only view a photo by its (random) address; only the server key uploads or deletes.

-- 6. Close public reads ----------------------------------------------------------------------------------
DROP POLICY IF EXISTS "Enable read access for all users" ON public.community_posts;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.community_comments;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.community_likes;

-- Check: counts of posts/comments, then only the three "Enable all access for service_role" policies (no "read for all")
SELECT 'posts' AS t, count(*) AS rows, sum(likes_count) AS likes, sum(comments_count) AS comments FROM public.community_posts
UNION ALL SELECT 'comments', count(*), sum(likes_count), NULL FROM public.community_comments;
SELECT tablename, policyname, roles FROM pg_policies WHERE schemaname = 'public' AND tablename LIKE 'community%' ORDER BY 1, 2;

-- Undo -----------------------------------------------------------------------------------------------------
-- CREATE POLICY "Enable read access for all users" ON public.community_posts FOR SELECT USING (true);
-- CREATE POLICY "Enable read access for all users" ON public.community_comments FOR SELECT USING (true);
-- CREATE POLICY "Enable read access for all users" ON public.community_likes FOR SELECT USING (true);
-- DROP TRIGGER IF EXISTS trg_community_post_likes ON public.community_likes;
-- DROP TRIGGER IF EXISTS trg_community_comments_count ON public.community_comments;
-- DROP TRIGGER IF EXISTS trg_community_comment_likes ON public.community_comment_likes;
-- DROP TABLE IF EXISTS public.community_post_views, public.community_comment_likes;
-- (the added columns can stay; the old site code ignores them)
