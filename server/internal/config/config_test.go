package config

import (
	"log/slog"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

const testDatabaseURL = "postgres://user:pass@localhost:5432/share"

func lookupFrom(env map[string]string) func(string) (string, bool) {
	return func(key string) (string, bool) {
		value, ok := env[key]
		return value, ok
	}
}

func TestLoadDefaults(t *testing.T) {
	cfg, err := LoadFrom(lookupFrom(map[string]string{"DATABASE_URL": testDatabaseURL}))

	require.NoError(t, err)
	assert.Equal(t, EnvProd, cfg.Env)
	assert.Equal(t, ":4242", cfg.ListenAddr)
	assert.Equal(t, slog.LevelInfo, cfg.LogLevel)
	assert.Equal(t, 10, cfg.RateLimit)
	assert.Equal(t, time.Hour, cfg.RateLimitWindow)
	assert.Equal(t, 500, cfg.MaxFiles)
	assert.Equal(t, 1<<20, cfg.MaxFileBytes)
	assert.Equal(t, int64(16<<20), cfg.MaxBodyBytes)
	assert.Equal(t, testDatabaseURL, cfg.DatabaseURL)
	assert.Equal(t, 2, cfg.DatabaseMaxConns)
	assert.Empty(t, cfg.TrustedProxyCIDRs)
}

func TestLoadOverrides(t *testing.T) {
	cfg, err := LoadFrom(lookupFrom(map[string]string{
		"ENV":                 "dev",
		"LOG_LEVEL":           "debug",
		"DATABASE_URL":        testDatabaseURL,
		"DATABASE_MAX_CONNS":  "10",
		"TRUSTED_PROXY_CIDRS": "10.0.0.0/8, ::1/128",
		"RATE_LIMIT_WINDOW":   "10m",
	}))

	require.NoError(t, err)
	assert.True(t, cfg.IsDev())
	assert.Equal(t, slog.LevelDebug, cfg.LogLevel)
	assert.Equal(t, 10, cfg.DatabaseMaxConns)
	assert.Equal(t, []string{"10.0.0.0/8", "::1/128"}, cfg.TrustedProxyCIDRs)
	assert.Equal(t, 10*time.Minute, cfg.RateLimitWindow)
}

// Clever Cloud injects these variables: the URI of the linked PostgreSQL
// add-on and the addresses of its load balancers.
func TestLoadReadsCleverCloudVariables(t *testing.T) {
	cfg, err := LoadFrom(lookupFrom(map[string]string{
		"POSTGRESQL_ADDON_URI": testDatabaseURL,
		"CC_REVERSE_PROXY_IPS": "192.0.2.10, 2001:db8::1",
	}))

	require.NoError(t, err)
	assert.Equal(t, testDatabaseURL, cfg.DatabaseURL)
	assert.Equal(t, []string{"192.0.2.10/32", "2001:db8::1/128"}, cfg.TrustedProxyCIDRs)
}

func TestLoadPrefersExplicitVariablesOverCleverCloudOnes(t *testing.T) {
	cfg, err := LoadFrom(lookupFrom(map[string]string{
		"DATABASE_URL":         testDatabaseURL,
		"POSTGRESQL_ADDON_URI": "postgres://other",
		"TRUSTED_PROXY_CIDRS":  "10.0.0.0/8",
		"CC_REVERSE_PROXY_IPS": "192.0.2.10",
	}))

	require.NoError(t, err)
	assert.Equal(t, testDatabaseURL, cfg.DatabaseURL)
	assert.Equal(t, []string{"10.0.0.0/8"}, cfg.TrustedProxyCIDRs)
}

func TestLoadRejectsInvalidValues(t *testing.T) {
	tests := map[string]map[string]string{
		"missing database": {},
		"bad env":          {"DATABASE_URL": "d", "ENV": "staging"},
		"bad int":          {"DATABASE_URL": "d", "MAX_FILES": "many"},
		"bad duration":     {"DATABASE_URL": "d", "RATE_LIMIT_WINDOW": "1 hour"},
		"bad log level":    {"DATABASE_URL": "d", "LOG_LEVEL": "verbose"},
		"bad cidr":         {"DATABASE_URL": "d", "TRUSTED_PROXY_CIDRS": "10.0.0.1"},
		"bad proxy ip":     {"DATABASE_URL": "d", "CC_REVERSE_PROXY_IPS": "not-an-ip"},
		"zero limit":       {"DATABASE_URL": "d", "MAX_FILE_BYTES": "0"},
		"zero connections": {"DATABASE_URL": "d", "DATABASE_MAX_CONNS": "0"},
	}

	for name, env := range tests {
		t.Run(name, func(t *testing.T) {
			_, err := LoadFrom(lookupFrom(env))

			require.Error(t, err)
		})
	}
}
