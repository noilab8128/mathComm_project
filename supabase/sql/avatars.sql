-- Profile photos (2026-12-30). Run once in the Supabase SQL editor.
-- Kept apart from "community-images" because that bucket's clean-up removes every photo that is in no post.
-- Public read (the address is random); no storage policies, so only the site's server key uploads or deletes
-- (src/app/api/user/avatar/route.ts). The browser crops and shrinks the photo to 512 x 512 first.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('avatars', 'avatars', true, 1048576, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = 1048576,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

-- Check: one row, public = true, 1048576, three types
SELECT id, public, file_size_limit, allowed_mime_types FROM storage.buckets WHERE id = 'avatars';

-- Undo (only after removing the files in it from the Storage page):
-- DELETE FROM storage.buckets WHERE id = 'avatars';
