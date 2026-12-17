import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireAuth } from "@/server/auth/service";
import { getDb, schema } from "@/server/db";
import { assertSameOrigin } from "@/server/security/csrf";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";

const profileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(24).nullable().optional(),
  institution: z.string().trim().max(120).nullable().optional(),
  city: z.string().trim().max(80).nullable().optional(),
  state: z.string().trim().max(80).nullable().optional(),
  graduationYear: z.number().int().min(1980).max(2040).nullable().optional(),
  dietaryNotes: z.string().trim().max(200).nullable().optional(),
  tshirtSize: z.enum(["XS", "S", "M", "L", "XL", "XXL"]).nullable().optional(),
  githubUrl: z.string().trim().url().max(200).nullable().or(z.literal("")).optional(),
  linkedinUrl: z.string().trim().url().max(200).nullable().or(z.literal("")).optional(),
});

export async function GET() {
  try {
    const session = await requireAuth();
    const db = getDb();
    const [profile] = await db
      .select()
      .from(schema.participantProfiles)
      .where(eq(schema.participantProfiles.userId, session.user.id))
      .limit(1);
    return jsonOk({ user: session.user, profile: profile ?? null });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await requireAuth();
    const body = await parseJsonBody(request, profileSchema);
    const db = getDb();

    if (body.name) {
      await db
        .update(schema.users)
        .set({ name: body.name, updatedAt: new Date() })
        .where(eq(schema.users.id, session.user.id));
    }

    const values = {
      userId: session.user.id,
      phone: body.phone ?? null,
      institution: body.institution ?? null,
      city: body.city ?? null,
      state: body.state ?? null,
      graduationYear: body.graduationYear ?? null,
      dietaryNotes: body.dietaryNotes ?? null,
      tshirtSize: body.tshirtSize ?? null,
      githubUrl: body.githubUrl || null,
      linkedinUrl: body.linkedinUrl || null,
      updatedAt: new Date(),
    };

    const [updated] = await db
      .insert(schema.participantProfiles)
      .values(values)
      .onConflictDoUpdate({
        target: schema.participantProfiles.userId,
        set: values,
      })
      .returning();

    return jsonOk({ profile: updated });
  } catch (err) {
    return handleRouteError(err);
  }
}
