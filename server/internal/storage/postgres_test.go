package storage

import (
	"context"
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// newTestStore returns a migrated store on a schema of its own, so tests never
// see each other's rows. It needs TEST_DATABASE_URL (see server/README.md).
func newTestStore(t *testing.T) *PostgresStore {
	t.Helper()
	databaseURL := os.Getenv("TEST_DATABASE_URL")
	if databaseURL == "" {
		t.Skip("TEST_DATABASE_URL is not set")
	}
	ctx := context.Background()

	admin, err := pgx.Connect(ctx, databaseURL)
	require.NoError(t, err)
	schema := fmt.Sprintf("test_%d", time.Now().UnixNano())
	_, err = admin.Exec(ctx, "CREATE SCHEMA "+schema)
	require.NoError(t, err)
	t.Cleanup(func() {
		_, err := admin.Exec(ctx, "DROP SCHEMA "+schema+" CASCADE")
		assert.NoError(t, err)
		assert.NoError(t, admin.Close(ctx))
	})

	separator := "?"
	if strings.Contains(databaseURL, "?") {
		separator = "&"
	}
	store, err := Open(ctx, databaseURL+separator+"search_path="+schema, 2)
	require.NoError(t, err)
	t.Cleanup(store.Shutdown)
	require.NoError(t, store.Migrate(ctx))
	return store
}

func testUpload(id string) Upload {
	return Upload{
		ID:        id,
		Hostname:  "prom-01",
		CreatedAt: time.Date(2027, 1, 2, 10, 0, 0, 0, time.UTC),
		Manifest:  []byte(`{"id":"` + id + `","hostname":"prom-01"}`),
		Files: []File{
			{Path: "rules/node.yml", SHA256: "aaa", Content: "groups: [] # é"},
			{Path: "k8s.yml", SHA256: "bbb", Content: "groups: []"},
		},
	}
}

func count(t *testing.T, store *PostgresStore, table string) int {
	t.Helper()
	var n int
	require.NoError(t, store.pool.QueryRow(context.Background(), "SELECT count(*) FROM "+table).Scan(&n))
	return n
}

func TestSaveStoresShareAndFiles(t *testing.T) {
	store := newTestStore(t)
	ctx := context.Background()
	upload := testUpload("2027-01-02/prom-01/100000.000Z")

	require.NoError(t, store.Save(ctx, upload))

	var hostname, manifestID string
	var createdAt time.Time
	require.NoError(t, store.pool.QueryRow(ctx,
		"SELECT hostname, manifest->>'id', created_at FROM shares WHERE id = $1 AND deleted_at IS NULL", upload.ID,
	).Scan(&hostname, &manifestID, &createdAt))
	assert.Equal(t, "prom-01", hostname)
	assert.Equal(t, upload.ID, manifestID)
	assert.True(t, upload.CreatedAt.Equal(createdAt))

	var content, sha256 string
	require.NoError(t, store.pool.QueryRow(ctx,
		"SELECT content, sha256 FROM share_files WHERE share_id = $1 AND path = $2", upload.ID, "rules/node.yml",
	).Scan(&content, &sha256))
	assert.Equal(t, "groups: [] # é", content)
	assert.Equal(t, "aaa", sha256)
	assert.Equal(t, 2, count(t, store, "share_files"))
}

func TestSaveNeverOverwritesAShare(t *testing.T) {
	store := newTestStore(t)
	ctx := context.Background()
	require.NoError(t, store.Save(ctx, testUpload("same")))

	require.Error(t, store.Save(ctx, testUpload("same")))

	assert.Equal(t, 1, count(t, store, "shares"))
	assert.Equal(t, 2, count(t, store, "share_files"))
}

func TestSaveIsAtomic(t *testing.T) {
	store := newTestStore(t)
	upload := testUpload("broken")
	upload.Files = append(upload.Files, upload.Files[0]) // violates the primary key

	require.Error(t, store.Save(context.Background(), upload))

	assert.Equal(t, 0, count(t, store, "shares"))
	assert.Equal(t, 0, count(t, store, "share_files"))
}

// Every instance migrates when it starts, including while the previous one
// still runs.
func TestMigrateIsRepeatable(t *testing.T) {
	store := newTestStore(t)
	require.NoError(t, store.Save(context.Background(), testUpload("kept")))

	require.NoError(t, store.Migrate(context.Background()))

	assert.Equal(t, 1, count(t, store, "shares"))
}

func TestPing(t *testing.T) {
	store := newTestStore(t)
	require.NoError(t, store.Ping(context.Background()))

	store.Shutdown()

	require.Error(t, store.Ping(context.Background()))
}
