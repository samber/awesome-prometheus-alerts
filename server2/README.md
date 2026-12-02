# Share server on Supabase (server2)

The default upload endpoint of `npx awesome-prometheus-alerts share`: a Supabase Edge Function that validates shared rule files and stores them in a private Supabase Storage bucket. No database table is used.

It is a drop-in alternative to the Go server in [`../server`](../server): same HTTP contract, same validation rules, same bucket layout and `manifest.json`, so the same review tooling reads both.

## Layout in Storage

```
shares/                                  (private bucket)
└── <YYYY-MM-DD>/<hostname>/<HHMMSS.mmm>Z/
    ├── <relative path of each shared file>.yml
    └── manifest.json                    (written last)
```

Skip folders without `manifest.json`: they are interrupted uploads. The manifest format is documented in [`../server/README.md`](../server/README.md#bucket-layout).

Supabase Storage speaks the S3 protocol, so you can review uploads with any S3 client: create S3 access keys in the dashboard (Storage > S3 Connection) and use the endpoint `https://<project-ref>.supabase.co/storage/v1/s3`.

## How it works

- `supabase/functions/shares/index.ts`: entrypoint, deployed as the `shares` function. It serves `https://<project-ref>.supabase.co/functions/v1/shares`, which is where the CLI posts when its server URL is `https://<project-ref>.supabase.co/functions`.
- The function is public (`verify_jwt = false`, `withSupabase({ auth: "none" })`): `npx` users have no Supabase key. Protection relies on validation, size limits and rate limiting.
- Files are written with the project's secret key (`ctx.supabaseAdmin`), which never leaves the function. The bucket is private and has no RLS policy, so the public publishable key cannot read or write it. Uploads use `upsert: false`: an existing object is never overwritten.
- The bucket only accepts `application/yaml` and `application/json` objects of at most 1 MiB.
- Rate limiting is kept in the memory of each function instance, keyed by the first `X-Forwarded-For` address. It is best effort: instances are recycled, and that header can be prefilled by a client. Client IPs are never logged or stored.

## Deploy

```sh
cd server2
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase seed buckets --remote          # creates the private "shares" bucket from config.toml
npx supabase functions deploy shares        # verify_jwt = false comes from config.toml
# optional: tune limits (see .env.dist)
npx supabase secrets set --env-file .env
```

Then point the CLI at it: set `DEFAULT_SERVER_URL` in `cli/src/constants.ts` to `https://<project-ref>.supabase.co/functions` before publishing, or pass `--server` / `APA_SHARE_URL`.

## Configuration

Function secrets (all optional, see [`.env.dist`](.env.dist)):

| Variable | Default | Description |
| --- | --- | --- |
| `SHARE_BUCKET` | `shares` | Storage bucket. |
| `SHARE_PREFIX` | (empty) | Optional key prefix in front of the date folders. |
| `RATE_LIMIT_REQUESTS` | `10` | Uploads per client IP and window, per function instance. |
| `RATE_LIMIT_WINDOW_SECONDS` | `3600` | Rate limit window. |
| `MAX_FILES` | `500` | Files per upload. |
| `MAX_FILE_BYTES` | `1048576` | Size of a single file. |
| `MAX_BODY_BYTES` | `16777216` | Size of the request body. |

`SUPABASE_URL` and the secret key are injected by the platform.

## Development

Tests need only [Deno](https://deno.com) 2:

```sh
cd server2/supabase/functions/shares
deno task test
deno task check
deno fmt --check . ../_shared && deno lint . ../_shared
```

A full local stack (Postgres, Storage, Edge Runtime) needs Docker:

```sh
cd server2
npx supabase start
npx supabase functions serve shares
node ../cli/dist/index.js share --server http://127.0.0.1:54321/functions <paths...>
```
