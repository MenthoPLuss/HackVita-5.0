import { eq } from "drizzle-orm";
import { requireOrganizer } from "@/server/auth/service";
import { getDb, schema } from "@/server/db";
import { recordAuditLog } from "@/server/security/audit";
import { assertSameOrigin } from "@/server/security/csrf";
import { AppError, getClientIp, handleRouteError, jsonOk } from "@/server/security/http";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await requireOrganizer();
    const { id } = await ctx.params;
    const db = getDb();

    const [campaign] = await db
      .select()
      .from(schema.emailCampaigns)
      .where(eq(schema.emailCampaigns.id, id))
      .limit(1);
    if (!campaign) throw new AppError("CAMPAIGN_NOT_FOUND", "Campaign not found.", 404);
    if (campaign.status !== "draft") {
      throw new AppError("INVALID_STATE", "Only draft campaigns can be approved.", 400);
    }

    const [updated] = await db
      .update(schema.emailCampaigns)
      .set({
        status: "approved",
        approvedByUserId: session.user.id,
        approvedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.emailCampaigns.id, id))
      .returning();

    await recordAuditLog({
      actorUserId: session.user.id,
      action: "email.campaign.approved",
      targetType: "email_campaign",
      targetId: id,
      ipAddress: getClientIp(request),
    });

    return jsonOk({ campaign: updated });
  } catch (err) {
    return handleRouteError(err);
  }
}
