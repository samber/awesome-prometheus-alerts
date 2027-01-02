// Package storage persists shared rule files in PostgreSQL.
package storage

import (
	"context"
	"io/fs"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/samber/oops"

	"github.com/samber/awesome-prometheus-alerts/server/schema"
)

// migrationLockKey identifies the advisory lock that keeps two starting
// instances from creating the same tables at once.
const migrationLockKey = 0x617061 // "apa"

// File is a rule file of an upload.
type File struct {
	Path    string
	SHA256  string
	Content string
}

// Upload is everything stored for one share.
type Upload struct {
	ID        string
	Hostname  string
	CreatedAt time.Time
	// Manifest is the JSON description of the upload.
	Manifest []byte
	Files    []File
}

// PostgresStore saves uploads in PostgreSQL.
type PostgresStore struct {
	pool *pgxpool.Pool
}

// Open returns a store on databaseURL. It does not connect: connections are
// opened on first use.
func Open(ctx context.Context, databaseURL string, maxConns int32) (*PostgresStore, error) {
	builder := oops.In("storage")
	cfg, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return nil, builder.Wrapf(err, "parse database URL")
	}
	cfg.MaxConns = maxConns
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, builder.Wrapf(err, "create connection pool")
	}
	return &PostgresStore{pool: pool}, nil
}

// Migrate runs the SQL files of the schema package in one transaction.
func (s *PostgresStore) Migrate(ctx context.Context) error {
	builder := oops.In("storage")
	names, err := fs.Glob(schema.Files, "*.sql")
	if err != nil {
		return builder.Wrapf(err, "list schema files")
	}

	err = pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, "SELECT pg_advisory_xact_lock($1)", migrationLockKey); err != nil {
			return builder.Wrapf(err, "lock")
		}
		for _, name := range names {
			sql, err := fs.ReadFile(schema.Files, name)
			if err != nil {
				return builder.With("file", name).Wrapf(err, "read schema file")
			}
			if _, err := tx.Exec(ctx, string(sql)); err != nil {
				return builder.With("file", name).Wrapf(err, "apply schema file")
			}
		}
		return nil
	})
	return builder.Wrapf(err, "migrate")
}

// Save stores the upload and its files in one transaction. It never overwrites
// an upload.
func (s *PostgresStore) Save(ctx context.Context, upload Upload) error {
	builder := oops.In("storage").With("upload_id", upload.ID)
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		_, err := tx.Exec(ctx,
			"INSERT INTO shares (id, hostname, manifest, created_at) VALUES ($1, $2, $3, $4)",
			upload.ID, upload.Hostname, upload.Manifest, upload.CreatedAt,
		)
		if err != nil {
			return builder.Wrapf(err, "insert share")
		}
		_, err = tx.CopyFrom(ctx,
			pgx.Identifier{"share_files"},
			[]string{"share_id", "path", "sha256", "content", "created_at"},
			pgx.CopyFromSlice(len(upload.Files), func(i int) ([]any, error) {
				file := upload.Files[i]
				return []any{upload.ID, file.Path, file.SHA256, file.Content, upload.CreatedAt}, nil
			}),
		)
		return builder.Wrapf(err, "insert files")
	})
	return builder.Wrapf(err, "save")
}

// Ping reports whether the database answers.
func (s *PostgresStore) Ping(ctx context.Context) error {
	return oops.In("storage").Wrapf(s.pool.Ping(ctx), "ping")
}

// Shutdown closes the connections. It lets samber/do stop the store.
func (s *PostgresStore) Shutdown() {
	s.pool.Close()
}
