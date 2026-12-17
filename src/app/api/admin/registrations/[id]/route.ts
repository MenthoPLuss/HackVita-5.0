import { z } from "zod";
import { updateAdminRegistrationStatus } from "@/server/admin/service";
import { requireOrganizer } from "@/server/auth/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { getClientIp, handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";

const patchSchema = z.object({
  status: z.enum(["submitted", "awaiting_payment", "confirmed", "waitlisted", "cancelled"]),
  reason: z.string().trim().min(3, "Provide an audit reason.").max(300),
});

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await requireOrganizer();
    const { id } = await ctx.params;
    const body = await parseJsonBody(request, patchSchema);
    const updated = await updateAdminRegistrationStatus({
      registrationId: id,
      nextStatus: body.status,
      reason: body.reason,
      actorUserId: session.user.id,
      ipAddress: getClientIp(request),
    });
    return jsonOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
