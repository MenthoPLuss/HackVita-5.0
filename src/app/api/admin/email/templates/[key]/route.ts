import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireOrganizer } from "@/server/auth/service";
import { getDb, schema } from "@/server/db";
import { renderTemplatePreview } from "@/server/email/queue";
import { recordAuditLog } from "@/server/security/audit";
import { assertSameOrigin } from "@/server/security/csrf";
import { getClientIp, handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";

const updateSchema = z.object({
  subjectTemplate: z.string().trim().min(1).max(200),
  htmlTemplate: z.string().trim().min(1).max(50_000),
  textTemplate: z.string().trim().min(1).max(20_000),
  category: z.enum(["transactional", "promotional"]).optional(),
});

export async function GET(_request: Request, ctx: { params: Promise<{ key: string }> }) {
  try {
    await requireOrganizer();
    const { key } = await ctx.params;
    const preview = await renderTemplatePreview({ templateKey: key });
    const db = getDb();
    const [row] = await db
      .select()
      .from(schema.emailTemplates)
      .where(eq(schema.emailTemplates.key, key))
      .limit(1);
    return jsonOk({ template: row ?? null, preview });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PUT(request: Request, ctx: { params: Promise<{ key: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await requireOrganizer();
    const { key } = await ctx.params;
    const body = await parseJsonBody(request, updateSchema);
    const db = getDb();
    const [updated] = await db
      .update(schema.emailTemplates)
      .set({
        subjectTemplate: body.subjectTemplate,
        htmlTemplate: body.htmlTemplate,
        textTemplate: body.textTemplate,
        ...(body.category ? { category: body.category } : {}),
        updatedByUserId: session.user.id,
        updatedAt: new Date(),
      })
      .where(eq(schema.emailTemplates.key, key))
      .returning();

    await recordAuditLog({
      actorUserId: session.user.id,
      action: "email.template.updated",
      targetType: "email_template",
      targetId: key,
      ipAddress: getClientIp(request),
    });

    const preview = await renderTemplatePreview({ templateKey: key });
    return jsonOk({ template: updated, preview });
  } catch (err) {
    return handleRouteError(err);
  }
}
