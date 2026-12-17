import { z } from "zod";
import { requireOrganizer } from "@/server/auth/service";
import { initiateOrganizerRefund } from "@/server/payments/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { getClientIp, handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";

const refundSchema = z.object({
  amountPaise: z.number().int().positive().optional(),
  reason: z.string().trim().min(3, "Enter a refund reason.").max(300),
});

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await requireOrganizer();
    const { id } = await ctx.params;
    const body = await parseJsonBody(request, refundSchema);
    const refund = await initiateOrganizerRefund({
      paymentId: id,
      amountPaise: body.amountPaise,
      reason: body.reason,
      actorUserId: session.user.id,
      ipAddress: getClientIp(request),
    });
    return jsonOk({ refund }, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
