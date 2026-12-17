import { desc } from "drizzle-orm";
import { z } from "zod";
import { requireOrganizer } from "@/server/auth/service";
import { getDb, schema } from "@/server/db";
import { recordAuditLog } from "@/server/security/audit";
import { assertSameOrigin } from "@/server/security/csrf";
import { getClientIp, handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";

const campaignSchema = z.object({
  title: z.string().trim().min(2).max(120),
  templateKey: z.string().trim().min(1),
  category: z.enum(["transactional", "promotional"]),
  subjectOverride: z.string().trim().max(200).optional(),
  bodyOverride: z.string().trim().max(20_000).optional(),
  segmentFilterJson: z
    .object({
      registrationStatuses: z
        .array(z.enum(["draft", "submitted", "awaiting_payment", "confirmed", "waitlisted", "cancelled"]))
        .optional(),
      participationModes: z.array(z.enum(["in_person", "remote"])).optional(),
      paymentStatuses: z.array(z.enum(["unpaid", "captured", "failed", "refunded"])).optional(),
      teamOnly: z.boolean().optional(),
      soloOnly: z.boolean().optional(),
    })
    .default({}),
});

export async function GET() {
  try {
    await requireOrganizer();
    const db = getDb();
    const campaigns = await db
      .select()
      .from(schema.emailCampaigns)
      .orderBy(desc(schema.emailCampaigns.createdAt))
      .limit(100);
    return jsonOk({ campaigns });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await requireOrganizer();
    const body = await parseJsonBody(request, campaignSchema);
    const db = getDb();

    const [created] = await db
      .insert(schema.emailCampaigns)
      .values({
        title: body.title,
        templateKey: body.templateKey,
        category: body.category,
        subjectOverride: body.subjectOverride || null,
        bodyOverride: body.bodyOverride || null,
        segmentFilterJson: body.segmentFilterJson,
        status: "draft",
        createdByUserId: session.user.id,
      })
      .returning();

    await recordAuditLog({
      actorUserId: session.user.id,
      action: "email.campaign.created",
      targetType: "email_campaign",
      targetId: created.id,
      metadata: { title: created.title, category: created.category },
      ipAddress: getClientIp(request),
    });

    return jsonOk({ campaign: created }, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
