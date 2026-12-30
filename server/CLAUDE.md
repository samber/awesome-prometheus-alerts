# CLAUDE.md — Share server

Project overview: `../CLAUDE.md`.

Supabase Edge Function (Deno, TypeScript) receiving uploads from the share CLI (`../cli`) and storing
them in Supabase Storage. Bucket layout, manifest, API, deployment and configuration: `README.md`.

## Architecture

- `supabase/config.toml` — the `shares` function (`verify_jwt = false`) and the private `shares` bucket.
- `supabase/migrations/` — the daily `pg_cron` keep-alive job that prevents Free-plan pausing.
- `../.github/workflows/share-server-publish.yml` — deploys on merge to `master` (migrations, buckets,
  function) with a project-scoped `SUPABASE_ACCESS_TOKEN`. Keep its permission list in sync with the
  CLI commands it runs (`supabase <command> --help` lists them).
- `supabase/functions/shares/index.ts` — entrypoint: `withSupabase({ auth: "none" })`, wiring only.
- `supabase/functions/shares/deno.json` — import map, tasks, fmt/lint settings; `deno.lock` beside it.
- `supabase/functions/_shared/` — all logic, free of Supabase imports except `storage.ts`, so it runs
  under `deno test` without a Supabase stack:
  - `validator.ts` — structural rule-file validation; `sanitize.ts` — hostname and path sanitization.
  - `share.ts` — the use case: validate, store files, then `manifest.json`.
  - `handler.ts` — HTTP contract; `rate_limit.ts`, `config.ts`; `storage.ts` — `SupabaseStore`.

## Invariants

- The HTTP contract and `manifest.json` are consumed by the CLI (`../cli/src/upload.ts`) and by the
  review tooling. Keep them backward compatible; bump `MANIFEST_SCHEMA_VERSION` on a breaking change.
- Size limits mirror the CLI constants in `../cli/src/constants.ts`. Change both sides together.
- `manifest.json` is written after every file of the upload: review tooling uses it as the commit marker.
- Only `RejectedFileError` and `NotRuleFileError` become rejections. Any other error is a server fault
  and must reach the handler as a 500, never be reported as a problem with the user's file.
- The function is public. Never relax validation, size limits or the private bucket on that basis.
- The secret key (`ctx.supabaseAdmin`) stays inside the function; the bucket has no RLS policy.
- Client IPs are personal data: rate limiting only, never logged or stored.
- No database table: uploads live in Storage only. The database only runs the keep-alive cron job.
  Discuss before adding a table.
- The keep-alive job must stay a real write (its `DELETE` on `cron.job_run_details`) and run more often
  than weekly: a read-only query may not count as activity for Supabase's pausing check.

## Commands

```sh
cd supabase/functions/shares
deno task test && deno task check
deno fmt --check . ../_shared && deno lint . ../_shared
```
