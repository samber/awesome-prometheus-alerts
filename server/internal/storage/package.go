package storage

import (
	"context"
	"log/slog"
	"time"

	"github.com/samber/do/v2"

	"github.com/samber/awesome-prometheus-alerts/server/internal/config"
)

const (
	// startupTimeout bounds the wait for a database that is still starting.
	startupTimeout = time.Minute
	startupDelay   = 2 * time.Second
)

// Package registers the PostgresStore, with its schema applied.
var Package = do.Package(
	do.Lazy(func(i do.Injector) (*PostgresStore, error) {
		cfg := do.MustInvoke[*config.Config](i)
		logger := do.MustInvoke[*slog.Logger](i)

		ctx, cancel := context.WithTimeout(context.Background(), startupTimeout)
		defer cancel()

		store, err := Open(ctx, cfg.DatabaseURL, int32(cfg.DatabaseMaxConns)) //nolint:gosec // bounded by config validation
		if err != nil {
			return nil, err
		}
		for {
			err = store.Migrate(ctx)
			if err == nil {
				return store, nil
			}
			logger.WarnContext(ctx, "database not ready yet", slog.Any("error", err))
			select {
			case <-ctx.Done():
				store.Shutdown()
				return nil, err
			case <-time.After(startupDelay):
			}
		}
	}),
)
