# Share server

The upload endpoint of `npx awesome-prometheus-alerts share`: a Go server that validates shared rule files and stores them in PostgreSQL for asynchronous review. It runs on Clever Cloud.

## Storage

| Table | One row per | Main columns |
| --- | --- | --- |
| `shares` | upload | `id`, `hostname`, `manifest` (JSONB), `created_at`, `deleted_at` |
| `share_files` | accepted file | `share_id`, `path`, `sha256`, `content`, `created_at`, `deleted_at` |

- An `id` reads `<YYYY-MM-DD>/<hostname>/<HHMMSS.mmm>Z`, in UTC.
- `<hostname>` is the client hostname, lowercased and reduced to `[a-z0-9.-]`.
- A share and its files are saved in one transaction.
- Rows are soft-deleted: set `deleted_at` instead of deleting.

`manifest` example, also the body of a successful upload:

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

## Reviewing uploads

Run these with `psql` on the connection URI of the database (Clever Cloud console > add-on > Information).

```sql
-- Latest uploads
SELECT id, jsonb_array_length(manifest->'files') AS files
FROM shares WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 20;

-- Files of one upload
SELECT path, content FROM share_files WHERE share_id = '<id>' AND deleted_at IS NULL;

-- Each distinct file once, when several hosts share the same one
SELECT DISTINCT ON (sha256) share_id, path, content
FROM share_files WHERE deleted_at IS NULL ORDER BY sha256, created_at;
```

## Validation

- A file is stored only if **every** YAML document in it is a Prometheus rule file (`groups`) or a `PrometheusRule` resource, with at least one alerting or recording rule. Anything else is rejected, which keeps credentials from other configuration files out of the database.
- Expressions are not parsed, so Loki, VictoriaMetrics and templated rules are collected too. Check PromQL during review with `promtool check rules`; for `PrometheusRule` files, extract `spec` first (e.g. `yq '.spec' file.yaml`).
- Structural problems that do not invalidate the whole file (rule without `expr`, group without `name`) are recorded as `issues`.
- Paths are sanitized (no absolute paths, no `..`, `.yml`/`.yaml` only, 12 levels and 256 characters at most).
- Files containing a NUL byte are rejected.
- If no file is valid, nothing is stored and the API answers `422` with the rejection reasons.

## API

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/v1/shares` | JSON `{"hostname", "client": {"name", "version"}, "files": [{"path", "content"}]}`. Returns `201` and the manifest. Errors: `400`, `413`, `415`, `422`, `429`, `500`, with `{"error", "rejected"?}`. |
| `GET` | `/healthz` | `200` when the database answers, `503` otherwise. |
| `GET` | `/` | Short usage text. |

## Security

- The endpoint is public: `npx` users have no account. Protection relies on validation, size limits and rate limiting.
- Rate limiting is per client IP (per /64 for IPv6) and kept in memory, so it restarts with each deployment. Client IPs are never logged or stored.
- `X-Forwarded-For` is read only when the request comes from a trusted proxy, and only its entries added by those proxies are believed.

## Deploy

Merging a change under `server/` to `master` deploys it: [`share-server-publish.yml`](../.github/workflows/share-server-publish.yml) tests the server, then runs `clever deploy`. It can also be run by hand from the Actions tab (from `master` only). It needs:

- the repository secrets `CLEVER_TOKEN` and `CLEVER_SECRET`, printed by `clever login` into `~/.config/clever-cloud/clever-tools.json`. They expire: `clever profile` shows when.
- the repository variable `CLEVER_APP_ID`.

Clever Cloud setup, once:

- a Go application (`pico`) and a PostgreSQL add-on (DEV plan), both in `par`, the add-on linked to the application;
- the environment variables of the application:

| Variable | Value |
| --- | --- |
| `CC_APP_FOLDER` | `server` |
| `CC_GO_PKG` | `./cmd/share-server` |
| `CC_HEALTH_CHECK_PATH` | `/healthz` |
| `LISTEN_ADDR` | `:8080` |

- the domain `awesome-prometheus-alerts-share.samber.dev`, added to the application, with the DNS record `awesome-prometheus-alerts-share CNAME domain.par.clever-cloud.com.` in `samber.dev`. Behind Cloudflare, set the record to DNS only: with the proxy on, the rate limit would count Cloudflare's addresses instead of the client's.

The DEV plan has no backups and holds 256 MB.

## Using another deployment

`DEFAULT_SERVER_URL` in `cli/src/constants.ts` points to the production server. For another deployment, pass `--server https://<host>` or set `APA_SHARE_URL`.

## Configuration

| Variable | Default | Description |
| --- | --- | --- |
| `ENV` | `prod` | `dev` (text logs) or `prod` (JSON logs). |
| `LISTEN_ADDR` | `:4242` | Address of the HTTP server. |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn` or `error`. |
| `DATABASE_URL` | `$POSTGRESQL_ADDON_URI` | PostgreSQL connection URL. Required. |
| `DATABASE_MAX_CONNS` | `2` | Size of the connection pool. |
| `TRUSTED_PROXY_CIDRS` | `$CC_REVERSE_PROXY_IPS` | Reverse proxies allowed to set `X-Forwarded-For`. |
| `RATE_LIMIT_REQUESTS` | `10` | Uploads per client IP and window. |
| `RATE_LIMIT_WINDOW` | `1h` | Rate limit window. |
| `MAX_FILES` | `500` | Files per upload. |
| `MAX_FILE_BYTES` | `1048576` | Size of a single file. |
| `MAX_BODY_BYTES` | `16777216` | Size of the request body. |

## Development

With Docker (PostgreSQL and hot reload), from the repository root:

```sh
cp server/.env.dist server/.env
docker compose up
node cli/dist/index.js share --server http://localhost:4242 <paths...>
```

Tests need Go, and an empty PostgreSQL database for the storage ones (skipped without it):

```sh
cd server
TEST_DATABASE_URL=postgres://share:share@localhost:5432/share go test -race ./...
golangci-lint run ./...
```
