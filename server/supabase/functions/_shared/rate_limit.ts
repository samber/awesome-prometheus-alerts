// Fixed-window rate limiter kept in the memory of one Edge Function instance.
//
// Best effort only: Supabase runs several instances and recycles them, and the
// client IP comes from X-Forwarded-For, which a client can prefill. It slows
// down a naive loop; it does not stop a determined abuser.

type Window = { start: number; count: number };

const PRUNE_THRESHOLD = 10_000;

export class RateLimiter {
  readonly #windows = new Map<string, Window>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  /** Records a request for key and reports whether it is allowed. */
  allow(key: string, now: number = Date.now()): boolean {
    if (this.#windows.size > PRUNE_THRESHOLD) {
      this.#prune(now);
    }
    const window = this.#windows.get(key);
    if (!window || now - window.start >= this.windowMs) {
      this.#windows.set(key, { start: now, count: 1 });
      return true;
    }
    window.count++;
    return window.count <= this.limit;
  }

  #prune(now: number): void {
    for (const [key, window] of this.#windows) {
      if (now - window.start >= this.windowMs) {
        this.#windows.delete(key);
      }
    }
  }
}

/** First X-Forwarded-For entry: client-supplied, so only good enough for best-effort limits. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "unknown";
}
