import { z } from "zod";
import { requireOrganizer } from "@/server/auth/service";
import { enqueueEmail, processPendingEmailJobs } from "@/server/email/queue";
import { DEFAULT_EMAIL_TEMPLATES } from "@/server/email/templates";
import { recordAuditLog } from "@/server/security/audit";
import { assertSameOrigin } from "@/server/security/csrf";
import { getClientIp, handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";

const testSendSchema = z.object({
  to: z.string().trim().email("Enter a valid test recipient email."),
});

export async function POST(request: Request, ctx: { params: Promise<{ key: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await requireOrganizer();
    const { key } = await ctx.params;
    const { to } = await parseJsonBody(request, testSendSchema);
    const def = DEFAULT_EMAIL_TEMPLATES.find((t) => t.key === key);

    const queued = await enqueueEmail({
      templateKey: key,
      to,
      categoryOverride: "transactional", // Test sends always deliver to organizer test address
      variables: def?.sampleData ?? { name: session.user.name },
    });
    const processResult = await processPendingEmailJobs(10);

    await recordAuditLog({
      actorUserId: session.user.id,
      action: "email.template.test_sent",
      targetType: "email_template",
      targetId: key,
      metadata: { to },
      ipAddress: getClientIp(request),
    });

    return jsonOk({ queued, processResult });
  } catch (err) {
    return handleRouteError(err);
  }
}
