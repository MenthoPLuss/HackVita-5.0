import { z } from "zod";
import { requireVerifiedParticipant } from "@/server/auth/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";
import { respondToInvitation } from "@/server/teams/service";

const respondSchema = z.object({
  decision: z.enum(["accept", "decline"]),
});

export async function POST(request: Request, ctx: { params: Promise<{ token: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await requireVerifiedParticipant();
    const { token } = await ctx.params;
    const { decision } = await parseJsonBody(request, respondSchema);
    const result = await respondToInvitation({
      tokenOrId: token,
      responderUserId: session.user.id,
      decision,
    });
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
