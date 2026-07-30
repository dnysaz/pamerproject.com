/**
 * Simple in-memory rate limiter untuk proteksi brute force & spam.
 * Gunakan di route handler yang sensitif (forgot-password, upload, dll).
 *
 * WARNING: In-memory — state hilang saat server restart.
 * Untuk production, gunakan Redis atau database.
 */

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const store = new Map<string, RateLimitEntry>();

// Cleanup expired entries setiap 5 menit
if (typeof setInterval !== "undefined") {
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of store) {
      if (now > entry.resetAt) store.delete(key);
    }
  }, 5 * 60 * 1000);
}

export interface RateLimitOptions {
  /** Max requests dalam window */
  max: number;
  /** Window dalam milidetik */
  windowMs: number;
}

const DEFAULTS: RateLimitOptions = {
  max: 5,
  windowMs: 60 * 1000, // 1 menit
};

/**
 * Cek rate limit untuk key tertentu.
 * Key biasanya: `${ip}:${endpoint}` atau `${userId}:${endpoint}`
 *
 * Returns: { allowed, remaining, resetAt }
 */
export function checkRateLimit(
  key: string,
  options: Partial<RateLimitOptions> = {}
): { allowed: boolean; remaining: number; resetAt: number } {
  const { max, windowMs } = { ...DEFAULTS, ...options };
  const now = Date.now();

  const entry = store.get(key);

  // First request or expired window
  if (!entry || now > entry.resetAt) {
    store.set(key, {
      count: 1,
      resetAt: now + windowMs,
    });
    return { allowed: true, remaining: max - 1, resetAt: now + windowMs };
  }

  // Within window — increment count
  entry.count++;

  if (entry.count > max) {
    return { allowed: false, remaining: 0, resetAt: entry.resetAt };
  }

  return { allowed: true, remaining: max - entry.count, resetAt: entry.resetAt };
}

/**
 * Dapatkan key untuk rate limit berdasarkan IP (dari request headers / IP).
 */
export function getRateLimitKey(req: Request, suffix: string): string {
  const forwarded = req.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || "unknown";
  return `${ip}:${suffix}`;
}
