// Package config loads the server configuration from environment variables.
package config

import (
	"fmt"
	"log/slog"
	"math"
	"net/netip"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/samber/oops"
)

// Environments accepted by the ENV variable.
const (
	EnvDev  = "dev"
	EnvProd = "prod"
)

const (
	defaultListenAddr      = ":4242"
	defaultRateLimit       = 10
	defaultRateLimitWindow = time.Hour
	defaultMaxFiles        = 500
	defaultMaxFileBytes    = 1 << 20 // 1 MiB
	// defaultMaxBodyBytes leaves room for JSON escaping on top of the CLI's
	// 10 MiB total content cap.
	defaultMaxBodyBytes = 16 << 20
	// defaultDatabaseMaxConns suits the Clever Cloud DEV plan, which allows 5
	// connections: a deployment runs the old and the new instance side by side.
	defaultDatabaseMaxConns = 2
)

// Config holds every runtime setting of the share server.
type Config struct {
	Env        string
	ListenAddr string
	LogLevel   slog.Level

	// TrustedProxyCIDRs lists reverse proxies allowed to set X-Forwarded-For.
	// When empty, the TCP peer address is the client IP.
	TrustedProxyCIDRs []string
	RateLimit         int
	RateLimitWindow   time.Duration

	MaxBodyBytes int64
	MaxFiles     int
	MaxFileBytes int

	// DatabaseURL is the PostgreSQL connection URL. It holds a password.
	DatabaseURL      string
	DatabaseMaxConns int
}

// IsDev reports whether the server runs in the development environment.
func (c *Config) IsDev() bool {
	return c.Env == EnvDev
}

// Load reads the configuration from the process environment.
func Load() (*Config, error) {
	return LoadFrom(os.LookupEnv)
}

// LoadFrom reads the configuration through lookup, which mirrors os.LookupEnv.
func LoadFrom(lookup func(string) (string, bool)) (*Config, error) {
	r := reader{lookup: lookup}
	cfg := &Config{
		Env:               r.string("ENV", EnvProd),
		ListenAddr:        r.string("LISTEN_ADDR", defaultListenAddr),
		LogLevel:          r.logLevel("LOG_LEVEL", slog.LevelInfo),
		TrustedProxyCIDRs: r.list("TRUSTED_PROXY_CIDRS"),
		RateLimit:         r.int("RATE_LIMIT_REQUESTS", defaultRateLimit),
		RateLimitWindow:   r.duration("RATE_LIMIT_WINDOW", defaultRateLimitWindow),
		MaxBodyBytes:      int64(r.int("MAX_BODY_BYTES", defaultMaxBodyBytes)),
		MaxFiles:          r.int("MAX_FILES", defaultMaxFiles),
		MaxFileBytes:      r.int("MAX_FILE_BYTES", defaultMaxFileBytes),
		// Clever Cloud sets POSTGRESQL_ADDON_URI on the applications linked to
		// a PostgreSQL add-on.
		DatabaseURL:      r.string("DATABASE_URL", r.string("POSTGRESQL_ADDON_URI", "")),
		DatabaseMaxConns: r.int("DATABASE_MAX_CONNS", defaultDatabaseMaxConns),
	}
	if len(cfg.TrustedProxyCIDRs) == 0 {
		cfg.TrustedProxyCIDRs = r.hostPrefixes("CC_REVERSE_PROXY_IPS")
	}
	if len(r.errs) > 0 {
		return nil, oops.In("config").Join(r.errs...)
	}
	if err := cfg.validate(); err != nil {
		return nil, err
	}
	return cfg, nil
}

func (c *Config) validate() error {
	builder := oops.In("config")
	if c.Env != EnvDev && c.Env != EnvProd {
		return builder.Errorf("ENV must be %q or %q, got %q", EnvDev, EnvProd, c.Env)
	}
	if c.DatabaseURL == "" {
		return builder.Errorf("DATABASE_URL or POSTGRESQL_ADDON_URI is required")
	}
	for _, cidr := range c.TrustedProxyCIDRs {
		if _, err := netip.ParsePrefix(cidr); err != nil {
			return builder.With("cidr", cidr).Wrapf(err, "TRUSTED_PROXY_CIDRS contains an invalid prefix")
		}
	}
	if c.RateLimit <= 0 || c.RateLimitWindow <= 0 {
		return builder.Errorf("RATE_LIMIT_REQUESTS and RATE_LIMIT_WINDOW must be positive")
	}
	if c.MaxFiles <= 0 || c.MaxFileBytes <= 0 || c.MaxBodyBytes <= 0 {
		return builder.Errorf("MAX_FILES, MAX_FILE_BYTES and MAX_BODY_BYTES must be positive")
	}
	if c.DatabaseMaxConns <= 0 || c.DatabaseMaxConns > math.MaxInt32 {
		return builder.Errorf("DATABASE_MAX_CONNS must be a positive 32-bit integer")
	}
	return nil
}

// reader accumulates parsing errors so that every invalid variable is
// reported at once instead of one per restart.
type reader struct {
	lookup func(string) (string, bool)
	errs   []error
}

func (r *reader) string(key string, fallback string) string {
	value, ok := r.lookup(key)
	value = strings.TrimSpace(value)
	if !ok || value == "" {
		return fallback
	}
	return value
}

func (r *reader) list(key string) []string {
	var items []string
	for item := range strings.SplitSeq(r.string(key, ""), ",") {
		if item = strings.TrimSpace(item); item != "" {
			items = append(items, item)
		}
	}
	return items
}

// hostPrefixes reads a list of IP addresses as single-address CIDRs. Clever
// Cloud sets CC_REVERSE_PROXY_IPS to the addresses of its load balancers.
func (r *reader) hostPrefixes(key string) []string {
	var prefixes []string
	for _, item := range r.list(key) {
		addr, err := netip.ParseAddr(item)
		if err != nil {
			r.errs = append(r.errs, fmt.Errorf("%s: %w", key, err))
			continue
		}
		prefixes = append(prefixes, netip.PrefixFrom(addr, addr.BitLen()).String())
	}
	return prefixes
}

func (r *reader) int(key string, fallback int) int {
	raw := r.string(key, "")
	if raw == "" {
		return fallback
	}
	value, err := strconv.Atoi(raw)
	if err != nil {
		r.errs = append(r.errs, fmt.Errorf("%s: %w", key, err))
		return fallback
	}
	return value
}

func (r *reader) duration(key string, fallback time.Duration) time.Duration {
	raw := r.string(key, "")
	if raw == "" {
		return fallback
	}
	value, err := time.ParseDuration(raw)
	if err != nil {
		r.errs = append(r.errs, fmt.Errorf("%s: %w", key, err))
		return fallback
	}
	return value
}

func (r *reader) logLevel(key string, fallback slog.Level) slog.Level {
	raw := r.string(key, "")
	if raw == "" {
		return fallback
	}
	var level slog.Level
	if err := level.UnmarshalText([]byte(raw)); err != nil {
		r.errs = append(r.errs, fmt.Errorf("%s: %w", key, err))
		return fallback
	}
	return level
}
