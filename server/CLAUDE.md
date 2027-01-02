# CLAUDE.md — Share server

Project overview: `../CLAUDE.md`.

Go HTTP server receiving uploads from the share CLI (`../cli`) and storing them in PostgreSQL. Tables,
API, configuration and deployment: `README.md`.

## Architecture

- `cmd/share-server/` — entrypoint: `samber/do` wiring and graceful shutdown.
- `internal/api/` — HTTP contract, per-IP rate limit, health check.
- `internal/share/` — the use case: sanitize, validate, save.
- `internal/rules/` — structural rule-file validation.
- `internal/storage/` — PostgreSQL (`pgx`), schema migration.
- `schema/` — SQL files embedded in the binary, run in lexical order at every start.
- `../.github/workflows/share-server-publish.yml` — tests, then deploys to Clever Cloud on merge to
  `master`.

Each package declares its services in `package.go`.

## Invariants

- The HTTP contract and the manifest are consumed by the CLI (`../cli/src/upload.ts`) and published CLI
  versions cannot be updated. Keep them backward compatible; bump `ManifestSchemaVersion` on a
  breaking change.
- Size limits mirror the CLI constants in `../cli/src/constants.ts`. Change both sides together.
- Every file in `schema/` must be safe to run again: there is no migration history.
- A share and its files are saved in one transaction, never one by one.
- No NUL byte may reach PostgreSQL: `text` and `jsonb` reject it, which would turn a bad file into a 500.
- The database is the Clever Cloud DEV plan: 256 MB, 5 connections shared by the old and new instances
  during a deployment, no backups, no extensions.
- The endpoint is public. Never relax validation or size limits on that basis.
- Client IPs are personal data: rate limiting only, never logged or stored.

## Commands

```sh
# Storage tests are skipped without TEST_DATABASE_URL (any empty PostgreSQL database).
TEST_DATABASE_URL=postgres://user:password@localhost:5432/dbname go test -race ./...
golangci-lint run ./...
```
