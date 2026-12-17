import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireAuth } from "@/server/auth/service";
import { getDb, schema } from "@/server/db";
import { assertSameOrigin } from "@/server/security/csrf";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";

const prefsSchema = z.object({
  promotionalOptIn: z.boolean(),
});

export async function GET() {
  try {
    const session = await requireAuth();
    const db = getDb();
    const [pref] = await db
      .select()
      .from(schema.emailPreferences)
      .where(eq(schema.emailPreferences.email, session.user.email))
      .limit(1);
    return jsonOk({
      promotionalOptIn: Boolean(pref?.promotionalOptIn && !pref.unsubscribedAt),
      unsubscribedAt: pref?.unsubscribedAt ?? null,
      suppressedReason: pref?.suppressedReason ?? null,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await requireAuth();
    const body = await parseJsonBody(request, prefsSchema);
    const db = getDb();
    const now = new Date();

    const [updated] = await db
      .insert(schema.emailPreferences)
      .values({
        userId: session.user.id,
        email: session.user.email,
        promotionalOptIn: body.promotionalOptIn,
        unsubscribedAt: body.promotionalOptIn ? null : now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: schema.emailPreferences.email,
        set: {
          userId: session.user.id,
          promotionalOptIn: body.promotionalOptIn,
          unsubscribedAt: body.promotionalOptIn ? null : now,
          updatedAt: now,
        },
      })
      .returning();

    return jsonOk({
      promotionalOptIn: updated.promotionalOptIn,
      unsubscribedAt: updated.unsubscribedAt,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
