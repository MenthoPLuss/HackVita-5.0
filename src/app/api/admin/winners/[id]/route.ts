import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireOrganizer } from "@/server/auth/service";
import { getDb, schema } from "@/server/db";
import { recordAuditLog } from "@/server/security/audit";
import { assertSameOrigin } from "@/server/security/csrf";
import { AppError, getClientIp, handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";

const patchWinnerSchema = z.object({
  award: z.string().trim().min(1).max(80).optional(),
  teamName: z.string().trim().min(1).max(120).optional(),
  institutions: z.array(z.string().trim().min(1).max(120)).optional(),
  projectName: z.string().trim().min(1).max(160).optional(),
  projectSummary: z.string().trim().min(1).max(1000).optional(),
  members: z.array(z.string().trim().min(1).max(80)).optional(),
  photos: z
    .array(
      z.object({
        src: z.string().trim().min(1).max(300),
        alt: z.string().trim().min(1).max(200),
        caption: z.string().trim().max(200).optional(),
      }),
    )
    .optional(),
  links: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(60),
        href: z.string().trim().url().max(300),
      }),
    )
    .optional(),
});

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await requireOrganizer();
    const { id } = await ctx.params;
    const body = await parseJsonBody(request, patchWinnerSchema);
    const db = getDb();
    const [existing] = await db
      .select()
      .from(schema.winnerRecords)
      .where(eq(schema.winnerRecords.id, id))
      .limit(1);
    if (!existing) throw new AppError("WINNER_NOT_FOUND", "Winner record not found.", 404);

    const [updated] = await db
      .update(schema.winnerRecords)
      .set({
        award: body.award ?? existing.award,
        teamName: body.teamName ?? existing.teamName,
        institutionsJson: body.institutions ?? existing.institutionsJson,
        projectName: body.projectName ?? existing.projectName,
        projectSummary: body.projectSummary ?? existing.projectSummary,
        membersJson: body.members ?? existing.membersJson,
        photosJson: body.photos ?? existing.photosJson,
        linksJson: body.links ?? existing.linksJson,
        updatedAt: new Date(),
      })
      .where(eq(schema.winnerRecords.id, id))
      .returning();

    await recordAuditLog({
      actorUserId: session.user.id,
      action: "admin.winner.updated",
      targetType: "winner_record",
      targetId: id,
      ipAddress: getClientIp(request),
    });

    return jsonOk({ winner: updated });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await requireOrganizer();
    const { id } = await ctx.params;
    const db = getDb();
    await db.delete(schema.winnerRecords).where(eq(schema.winnerRecords.id, id));
    await recordAuditLog({
      actorUserId: session.user.id,
      action: "admin.winner.deleted",
      targetType: "winner_record",
      targetId: id,
      ipAddress: getClientIp(request),
    });
    return jsonOk({ deleted: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
