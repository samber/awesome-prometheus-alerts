# Share server

The upload endpoint of `npx awesome-prometheus-alerts share`: a Supabase Edge Function that validates shared rule files and stores them in a private Supabase Storage bucket for asynchronous review. No database table is used.

## Layout in Storage

```
shares/                                  (private bucket)
└── <YYYY-MM-DD>/<hostname>/<HHMMSS.mmm>Z/
    ├── <relative path of each shared file>.yml
    └── manifest.json                    (written last)
```

- Dates and times are UTC.
- `<hostname>` is the client hostname, lowercased and reduced to `[a-z0-9.-]`.
- The time folder keeps several uploads from the same host on the same day apart.
- `manifest.json` is written **last**. A folder without it is an interrupted upload: skip it when processing.

`manifest.json` example:

```json
{
  "schema_version": 1,
  "id": "2026-11-08/prom-01.example.com/143012.457Z",
  "received_at": "2026-11-08T14:30:12.457Z",
  "hostname": "prom-01.example.com",
  "client": { "name": "awesome-prometheus-alerts", "version": "0.1.0" },
  "files": [
    {
      "path": "rules/node.yml",
      "size": 2048,
      "sha256": "…",
      "documents": 1,
      "formats": ["prometheus"],
      "groups": 2,
      "alerting_rules": 14,
      "recording_rules": 3,
      "issues": [
        { "document": 1, "group": "node", "rule": "HostDown", "message": "rule has no expr" }
      ]
    }
  ],
  "rejected": [
    { "path": "prometheus.yml", "reason": "not a rule file: document 1: no groups key" }
  ]
}
```

Use `sha256` to deduplicate files shared by several hosts.

Supabase Storage speaks the S3 protocol, so you can review uploads with any S3 client: create S3 access keys in the dashboard (Storage > S3 Connection) and use the endpoint `https://<project-ref>.supabase.co/storage/v1/s3`.

## Validation

- A file is stored only if **every** YAML document in it is a Prometheus rule file (`groups`) or a `PrometheusRule` resource, with at least one alerting or recording rule. Anything else is rejected, which keeps credentials from other configuration files out of the bucket.
- Expressions are not parsed, so Loki, VictoriaMetrics and templated rules are collected too. Check PromQL during review with `promtool check rules`; for `PrometheusRule` files, extract `spec` first (e.g. `yq '.spec' file.yaml`).
- Structural problems that do not invalidate the whole file (rule without `expr`, group without `name`) are recorded as `issues`.
- Paths are sanitized (no absolute paths, no `..`, `.yml`/`.yaml` only, 12 levels and 256 characters at most).
- If no file is valid, nothing is stored and the API answers `422` with the rejection reasons.

## API

The function is deployed as `shares`, so its URL is `https://<project-ref>.supabase.co/functions/v1/shares`. The CLI posts there when its server URL is `https://<project-ref>.supabase.co/functions`.

| Method | Description |
| --- | --- |
| `POST` | JSON `{"hostname", "client": {"name", "version"}, "files": [{"path", "content"}]}`. Returns `201` and the manifest. Errors: `400`, `413`, `415`, `422`, `429`, `500`, with `{"error", "rejected"?}`. |
| `GET …/healthz` | Liveness probe. |
| `GET` | Short usage text. |

## Security

- The function is public (`verify_jwt = false`, `withSupabase({ auth: "none" })`): `npx` users have no Supabase key. Protection relies on validation, size limits and rate limiting.
- Files are written with the project's secret key (`ctx.supabaseAdmin`), which never leaves the function. The bucket is private and has no RLS policy, so the public publishable key cannot read or write it. Uploads use `upsert: false`: an existing object is never overwritten.
- The bucket only accepts `application/yaml` and `application/json` objects of at most 1 MiB.
- Rate limiting is kept in the memory of each function instance, keyed by the first `X-Forwarded-For` address. It is best effort: instances are recycled, and that header can be prefilled by a client. Client IPs are never logged or stored.

## Deploy

Merging a change under `server/` to `master` deploys it: [`share-server-publish.yml`](../.github/workflows/share-server-publish.yml) tests the function, applies migrations, creates the buckets and deploys the function. It can also be run by hand from the Actions tab (from `master` only). It needs one repository secret, `SUPABASE_ACCESS_TOKEN`: a personal access token scoped to the project, with the permissions listed at the top of the workflow.

To deploy by hand from your machine:

```sh
cd server
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase seed buckets --remote          # creates the private "shares" bucket from config.toml
npx supabase db push --remote               # schedules the keep-alive cron job (supabase/migrations)
npx supabase functions deploy shares        # verify_jwt = false comes from config.toml
# optional: tune limits (see .env.dist)
npx supabase secrets set --env-file .env
```

## Keep-alive

Supabase pauses Free-plan projects after about a week without database activity, and a paused project makes every upload fail until it is resumed by hand from the dashboard. Uploads may be rarer than weekly, so a `pg_cron` job (`keep-alive-and-cron-history-cleanup`, daily at 03:17 UTC) deletes `pg_cron` run records older than 7 days. That is real database activity, and the cleanup Supabase recommends anyway, since `cron.job_run_details` is never purged automatically.

The job runs inside the database: it prevents a pause, but cannot resume a project that is already paused. Supabase does not document exactly what counts as activity. Check the project status after a quiet week, and run `select * from cron.job_run_details order by end_time desc limit 5;` to see the job's last runs.

## Using another deployment

`DEFAULT_SERVER_URL` in `cli/src/constants.ts` points to the production project. For another deployment, pass `--server https://<project-ref>.supabase.co/functions` or set `APA_SHARE_URL`.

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
cd server/supabase/functions/shares
deno task test
deno task check
deno fmt --check . ../_shared && deno lint . ../_shared
```

A full local stack (Postgres, Storage, Edge Runtime) needs Docker:

```sh
cd server
npx supabase start
npx supabase functions serve shares
node ../cli/dist/index.js share --server http://127.0.0.1:54321/functions <paths...>
```
