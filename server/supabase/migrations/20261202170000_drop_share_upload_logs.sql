-- Uploads live in Supabase Storage only (see server/README.md). This table,
-- created directly on the project outside the repository, holds no data and
-- nothing reads or writes it.
drop table if exists public.share_upload_logs;
