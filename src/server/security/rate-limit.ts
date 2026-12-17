import "server-only";
import { eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured, schema } from "@/server/db";
import { AppError } from "./http";

const memoryBuckets = new Map<string, { count: number; resetAtMs: number }>();

export function resetRateLimitsForTest() {
  memoryBuckets.clear();
}

export async function checkRateLimit(
  key: string,
  options: { limit: number; windowMs: number },
): Promise<{ allowed: boolean; remaining: number; resetAt: Date }> {
  const nowMs = Date.now();

  if (!isDatabaseConfigured() || process.env.NODE_ENV === "test") {
    const existing = memoryBuckets.get(key);
    if (!existing || existing.resetAtMs <= nowMs) {
      const resetAtMs = nowMs + options.windowMs;
      memoryBuckets.set(key, { count: 1, resetAtMs });
      return { allowed: true, remaining: Math.max(0, options.limit - 1), resetAt: new Date(resetAtMs) };
    }
    existing.count += 1;
    const allowed = existing.count <= options.limit;
    return {
      allowed,
      remaining: Math.max(0, options.limit - existing.count),
      resetAt: new Date(existing.resetAtMs),
    };
  }

  const db = getDb();
  const [existing] = await db
    .select()
    .from(schema.rateLimitBuckets)
    .where(eq(schema.rateLimitBuckets.key, key))
    .limit(1);

  const nextReset = new Date(nowMs + options.windowMs);
  if (!existing || existing.resetAt.getTime() <= nowMs) {
    await db
      .insert(schema.rateLimitBuckets)
      .values({ key, count: 1, resetAt: nextReset })
      .onConflictDoUpdate({
        target: schema.rateLimitBuckets.key,
        set: { count: 1, resetAt: nextReset },
      });
    return { allowed: true, remaining: Math.max(0, options.limit - 1), resetAt: nextReset };
  }

  const nextCount = existing.count + 1;
  await db
    .update(schema.rateLimitBuckets)
    .set({ count: nextCount })
    .where(eq(schema.rateLimitBuckets.key, key));

  return {
    allowed: nextCount <= options.limit,
    remaining: Math.max(0, options.limit - nextCount),
    resetAt: existing.resetAt,
  };
}

export async function enforceRateLimit(
  key: string,
  options: { limit: number; windowMs: number; message?: string },
): Promise<void> {
  const result = await checkRateLimit(key, options);
  if (!result.allowed) {
    throw new AppError(
      "RATE_LIMITED",
      options.message ?? "Too many requests. Please wait a moment before trying again.",
      429,
      { resetAt: result.resetAt.toISOString() },
    );
  }
}
