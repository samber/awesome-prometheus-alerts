-- Keeps the project from being paused, and bounds pg_cron's run history.
--
-- Supabase pauses Free-plan projects after about a week without database
-- activity, and a paused project makes every `npx awesome-prometheus-alerts
-- share` fail until it is resumed by hand. This daily job is real database
-- activity (a DELETE, plus the run record pg_cron writes), so the share server
-- stays up even when nobody shares for weeks. It runs inside the database: it
-- prevents a pause, but cannot resume a project that is already paused.
--
-- The DELETE is also the housekeeping Supabase recommends, since
-- cron.job_run_details is never cleaned up automatically.

create extension if not exists pg_cron;

-- cron.schedule() replaces any job with the same name, so applying this
-- migration again is harmless.
select cron.schedule(
  'keep-alive-and-cron-history-cleanup',
  '17 3 * * *', -- daily at 03:17 UTC
  $$ delete from cron.job_run_details where end_time < now() - interval '7 days' $$
);
