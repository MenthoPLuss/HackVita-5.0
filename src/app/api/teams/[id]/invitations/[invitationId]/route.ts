import { requireVerifiedParticipant } from "@/server/auth/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { handleRouteError, jsonOk } from "@/server/security/http";
import { revokeInvitation } from "@/server/teams/service";

export async function DELETE(
  request: Request,
  ctx: { params: Promise<{ id: string; invitationId: string }> },
) {
  try {
    assertSameOrigin(request);
    const session = await requireVerifiedParticipant();
    const { invitationId } = await ctx.params;
    const result = await revokeInvitation(invitationId, session.user.id);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
