/**
 * Simple in-memory token-bucket rate limiter.
 *
 *   const rl = rateLimit(`login:${ip}`, { max: 5, windowMs: 60_000 });
 *   if (!rl.ok) return tooManyRequests(rl.retryAfterSeconds);
 *
 * Notes:
 *  - Single-instance only. On multi-instance deployments use Redis.
 *  - Buckets are pruned opportunistically when a bucket's window expires.
 */

type Bucket = { count: number; resetAt: number };

const store = new Map<string, Bucket>();

export type RateLimitOptions = {
  /** Max requests permitted in the window */
  max: number;
  /** Window duration in milliseconds */
  windowMs: number;
};

export type RateLimitResult = {
  ok: boolean;
  remaining: number;
  retryAfterSeconds: number;
  resetAt: number;
};

export function rateLimit(key: string, opts: RateLimitOptions): RateLimitResult {
  const now = Date.now();
  const existing = store.get(key);

  if (!existing || existing.resetAt <= now) {
    const resetAt = now + opts.windowMs;
    store.set(key, { count: 1, resetAt });
    return {
      ok: true,
      remaining: opts.max - 1,
      retryAfterSeconds: 0,
      resetAt,
    };
  }

  if (existing.count >= opts.max) {
    return {
      ok: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      resetAt: existing.resetAt,
    };
  }

  existing.count += 1;
  store.set(key, existing);
  return {
    ok: true,
    remaining: opts.max - existing.count,
    retryAfterSeconds: 0,
    resetAt: existing.resetAt,
  };
}

/** Extract a best-effort client identifier from a request. */
export function clientKey(req: Request, prefix: string): string {
  const fwd = req.headers.get("x-forwarded-for");
  const ip = fwd ? fwd.split(",")[0].trim() : "unknown";
  return `${prefix}:${ip}`;
}

/**
 * Periodic pruning. Buckets whose window has expired are removed so the
 * map doesn't grow unbounded. Called on every Nth invocation.
 */
let pruneCounter = 0;
export function pruneExpired(force = false) {
  pruneCounter += 1;
  if (!force && pruneCounter % 100 !== 0) return;
  const now = Date.now();
  for (const [key, bucket] of store.entries()) {
    if (bucket.resetAt <= now) store.delete(key);
  }
}

/** For tests. */
export function _reset() {
  store.clear();
  pruneCounter = 0;
}
