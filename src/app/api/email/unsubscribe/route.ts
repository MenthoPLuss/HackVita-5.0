import { and, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/server/db";
import { assertSameOrigin } from "@/server/security/csrf";
import { sha256Hex } from "@/server/security/crypto";
import { AppError, handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";

const unsubSchema = z.object({
  token: z.string().min(10).optional(),
  email: z.string().trim().email().optional(),
});

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const body = await parseJsonBody(request, unsubSchema);
    const db = getDb();
    const now = new Date();

    if (body.token) {
      const [tok] = await db
        .select()
        .from(schema.authTokens)
        .where(
          and(
            eq(schema.authTokens.tokenHash, sha256Hex(body.token)),
            eq(schema.authTokens.type, "unsubscribe"),
            isNull(schema.authTokens.usedAt),
            gt(schema.authTokens.expiresAt, now),
          ),
        )
        .limit(1);

      if (!tok) {
        throw new AppError("INVALID_OR_EXPIRED_TOKEN", "Unsubscribe link is invalid or expired.", 400);
      }
      await db.update(schema.authTokens).set({ usedAt: now }).where(eq(schema.authTokens.id, tok.id));
      await db
        .update(schema.emailPreferences)
        .set({ promotionalOptIn: false, unsubscribedAt: now, updatedAt: now })
        .where(eq(schema.emailPreferences.userId, tok.userId));
      return jsonOk({ unsubscribed: true });
    }

    if (body.email) {
      const email = body.email.trim().toLowerCase();
      await db
        .insert(schema.emailPreferences)
        .values({ email, promotionalOptIn: false, unsubscribedAt: now, updatedAt: now })
        .onConflictDoUpdate({
          target: schema.emailPreferences.email,
          set: { promotionalOptIn: false, unsubscribedAt: now, updatedAt: now },
        });
      return jsonOk({ unsubscribed: true });
    }

    throw new AppError("MISSING_PARAMS", "Provide an unsubscribe token or email address.", 400);
  } catch (err) {
    return handleRouteError(err);
  }
}
