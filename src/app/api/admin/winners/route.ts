import { asc } from "drizzle-orm";
import { z } from "zod";
import { requireOrganizer } from "@/server/auth/service";
import { getDb, schema } from "@/server/db";
import { recordAuditLog } from "@/server/security/audit";
import { assertSameOrigin } from "@/server/security/csrf";
import { getClientIp, handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";

const winnerSchema = z.object({
  editionId: z.string().trim().min(1),
  award: z.string().trim().min(1).max(80),
  teamName: z.string().trim().min(1).max(120),
  institutions: z.array(z.string().trim().min(1).max(120)).default([]),
  projectName: z.string().trim().min(1).max(160),
  projectSummary: z.string().trim().min(1).max(1000),
  members: z.array(z.string().trim().min(1).max(80)).default([]),
  photos: z
    .array(
      z.object({
        src: z.string().trim().min(1).max(300),
        alt: z.string().trim().min(1).max(200),
        caption: z.string().trim().max(200).optional(),
      }),
    )
    .default([]),
  links: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(60),
        href: z.string().trim().url().max(300),
      }),
    )
    .default([]),
  sortOrder: z.number().int().default(0),
});

export async function GET() {
  try {
    await requireOrganizer();
    const db = getDb();
    const editions = await db.select().from(schema.editions).orderBy(asc(schema.editions.sortOrder));
    const winners = await db
      .select()
      .from(schema.winnerRecords)
      .orderBy(asc(schema.winnerRecords.sortOrder), asc(schema.winnerRecords.createdAt));
    return jsonOk({ editions, winners });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await requireOrganizer();
    const body = await parseJsonBody(request, winnerSchema);
    const db = getDb();
    const [created] = await db
      .insert(schema.winnerRecords)
      .values({
        editionId: body.editionId,
        award: body.award,
        teamName: body.teamName,
        institutionsJson: body.institutions,
        projectName: body.projectName,
        projectSummary: body.projectSummary,
        membersJson: body.members,
        photosJson: body.photos,
        linksJson: body.links,
        sortOrder: body.sortOrder,
      })
      .returning();

    await recordAuditLog({
      actorUserId: session.user.id,
      action: "admin.winner.created",
      targetType: "winner_record",
      targetId: created.id,
      metadata: { editionId: created.editionId, teamName: created.teamName },
      ipAddress: getClientIp(request),
    });

    return jsonOk({ winner: created }, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
