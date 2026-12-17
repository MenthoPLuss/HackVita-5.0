import { z } from "zod";
import { requireVerifiedParticipant } from "@/server/auth/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";
import { cancelRegistration } from "@/server/registrations/service";

const cancelSchema = z.object({
  reason: z.string().trim().max(240).optional(),
});

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await requireVerifiedParticipant();
    const { id } = await ctx.params;
    const body = await parseJsonBody(request, cancelSchema);
    const registration = await cancelRegistration({
      registrationId: id,
      actorUserId: session.user.id,
      reason: body.reason,
    });
    return jsonOk({ registration });
  } catch (err) {
    return handleRouteError(err);
  }
}
