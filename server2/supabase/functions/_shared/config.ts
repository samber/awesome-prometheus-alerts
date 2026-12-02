// Function configuration, from secrets set with `supabase secrets set`.
// Defaults mirror server/internal/config and the CLI limits in cli/src/constants.ts.

export type Config = {
  bucket: string;
  /** Optional key prefix in front of the date folders. */
  prefix: string;
  maxFiles: number;
  maxFileBytes: number;
  maxBodyBytes: number;
  rateLimitRequests: number;
  rateLimitWindowMs: number;
};

export function loadConfig(env: Record<string, string | undefined>): Config {
  const errors: string[] = [];
  const positiveInt = (key: string, fallback: number): number => {
    const raw = env[key]?.trim();
    if (!raw) {
      return fallback;
    }
    const value = Number(raw);
    if (!Number.isInteger(value) || value <= 0) {
      errors.push(`${key} must be a positive integer, got ${JSON.stringify(raw)}`);
      return fallback;
    }
    return value;
  };

  const config: Config = {
    bucket: env.SHARE_BUCKET?.trim() || "shares",
    prefix: (env.SHARE_PREFIX ?? "").trim().replace(/^\/+|\/+$/g, ""),
    maxFiles: positiveInt("MAX_FILES", 500),
    maxFileBytes: positiveInt("MAX_FILE_BYTES", 1024 * 1024),
    // Leaves room for JSON escaping on top of the CLI's 10 MiB content cap.
    maxBodyBytes: positiveInt("MAX_BODY_BYTES", 16 * 1024 * 1024),
    rateLimitRequests: positiveInt("RATE_LIMIT_REQUESTS", 10),
    rateLimitWindowMs: positiveInt("RATE_LIMIT_WINDOW_SECONDS", 3600) * 1000,
  };
  if (errors.length > 0) {
    throw new Error(`invalid configuration: ${errors.join("; ")}`);
  }
  return config;
}
