// Lightweight in-memory fixed-window rate limiter (per Worker isolate).
// Good enough to blunt brute-force logins, write floods, and admin spam
// without adding a KV/D1 round-trip to every request.

export const RATE_RULES = Object.freeze({
  // /api/login, /api/guest — keyed by client IP
  auth: Object.freeze({ limit: 10, windowMs: 60_000 }),
  // /api/profile, /api/goal, /api/deactivate — keyed by user id
  write: Object.freeze({ limit: 30, windowMs: 60_000 }),
  // /api/admin/* — keyed by admin user id
  admin: Object.freeze({ limit: 60, windowMs: 60_000 }),
});

// Best-effort client IP: Cloudflare's header first, then X-Forwarded-For.
export function clientIp(req) {
  const cf = req.headers.get('CF-Connecting-IP');
  if (cf && cf.trim()) return cf.trim();
  const fwd = req.headers.get('X-Forwarded-For');
  if (fwd) {
    const first = fwd.split(',')[0].trim();
    if (first) return first;
  }
  return 'local';
}

export function createRateLimiter({ now = () => Date.now(), maxKeys = 5000 } = {}) {
  const buckets = new Map();

  function hit(key, limit, windowMs) {
    const t = now();
    let b = buckets.get(key);
    if (!b || t - b.start >= windowMs || t < b.start) {
      b = { start: t, count: 0 };
      buckets.set(key, b);
    }
    b.count++;
    if (buckets.size > maxKeys) {
      // Drop the oldest entries (Map keeps insertion order).
      for (const k of buckets.keys()) {
        if (buckets.size <= maxKeys) break;
        if (k !== key) buckets.delete(k);
      }
    }
    if (b.count > limit) {
      const retryAfter = Math.max(1, Math.ceil((b.start + windowMs - t) / 1000));
      return { ok: false, retryAfter, remaining: 0, limit, windowMs };
    }
    return { ok: true, retryAfter: 0, remaining: Math.max(0, limit - b.count), limit, windowMs };
  }

  return {
    hit,
    reset: () => buckets.clear(),
    get size() {
      return buckets.size;
    },
  };
}
