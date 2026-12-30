-- Sharing on social media: what is shared, the visits it brings, and the sign-ups that follow (2026-12-30).
-- Run once in the Supabase SQL editor. Written only by the site's server key (src/app/api/share/track/route.ts),
-- with no cookie on the visitor's device;
-- read by the admin Overview. No personal data beyond the sharer's / new member's user id.
--
--   kind     'share'  a Share button was used (user_id = the sharer when signed in, else null)
--            'visit'  someone opened a shared link (/problems/<no>?utm_medium=share); never a user id
--            'signup' someone who came from a shared link finished sign-up (user_id = the new member, once)
--   channel  x, facebook, reddit, whatsapp, native (phone share sheet), copy, download, other
CREATE TABLE IF NOT EXISTS public.share_events (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    created_at  timestamptz NOT NULL DEFAULT now(),
    kind        text NOT NULL CHECK (kind IN ('share', 'visit', 'signup')),
    channel     text NOT NULL DEFAULT 'other' CHECK (channel IN ('x', 'facebook', 'reddit', 'whatsapp', 'native', 'copy', 'download', 'other')),
    problem_id  uuid REFERENCES public.problems(id) ON DELETE SET NULL,
    user_id     uuid REFERENCES next_auth.users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS share_events_created_idx ON public.share_events (created_at DESC);
CREATE INDEX IF NOT EXISTS share_events_problem_idx ON public.share_events (problem_id, kind);
-- One sign-up per member
CREATE UNIQUE INDEX IF NOT EXISTS share_events_one_signup ON public.share_events (user_id) WHERE kind = 'signup';

-- Server key only: row level security on, no policies, nothing granted to the public or signed-in roles
ALTER TABLE public.share_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.share_events FROM anon, authenticated;

-- Check: the table exists and is empty, RLS is on, and there are no policies
SELECT count(*) AS rows FROM public.share_events;
SELECT relrowsecurity AS rls_on FROM pg_class WHERE oid = 'public.share_events'::regclass;
SELECT count(*) AS policies FROM pg_policies WHERE schemaname = 'public' AND tablename = 'share_events';

-- Undo:
-- DROP TABLE IF EXISTS public.share_events;
