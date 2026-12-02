# CLAUDE.md — Share server on Supabase (server2)

Supabase Edge Function (Deno, TypeScript) receiving uploads from the share CLI (`../cli`) and storing
them in Supabase Storage. It is the CLI's default endpoint. Deployment and configuration: `README.md`.

## Architecture

- `supabase/config.toml` — the `shares` function (`verify_jwt = false`) and the private `shares` bucket.
- `supabase/functions/shares/index.ts` — entrypoint: `withSupabase({ auth: "none" })`, wiring only.
- `supabase/functions/shares/deno.json` — import map, tasks, fmt/lint settings; `deno.lock` beside it.
- `supabase/functions/_shared/` — all logic, free of Supabase imports except `storage.ts`, so it runs
  under `deno test` without a Supabase stack:
  - `validator.ts`, `sanitize.ts`, `share.ts` — ports of `../server/internal/{rules,share}`.
  - `handler.ts` — HTTP contract; `rate_limit.ts`, `config.ts`; `storage.ts` — `SupabaseStore`.

## Invariants

- Parity with `../server`: same HTTP contract, validation results, rejection reasons, bucket layout and
  `manifest.json`. A change to one server's behaviour must be mirrored in the other, tests included.
- `manifest.json` is written after every file of the upload: review tooling uses it as the commit marker.
- Only `RejectedFileError` and `NotRuleFileError` become rejections. Any other error is a server fault
  and must reach the handler as a 500, never be reported as a problem with the user's file.
- The function is public. Never relax validation, size limits or the private bucket on that basis.
- The secret key (`ctx.supabaseAdmin`) stays inside the function; the bucket has no RLS policy.
- Client IPs are personal data: rate limiting only, never logged or stored.
- No database table: the user chose Storage only. Discuss before adding one.

## Commands

```sh
cd supabase/functions/shares
deno task test && deno task check
deno fmt --check . ../_shared && deno lint . ../_shared
```
