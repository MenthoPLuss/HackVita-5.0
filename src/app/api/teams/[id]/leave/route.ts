import { requireVerifiedParticipant } from "@/server/auth/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { handleRouteError, jsonOk } from "@/server/security/http";
import { removeTeamMember } from "@/server/teams/service";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await requireVerifiedParticipant();
    const { id } = await ctx.params;
    const result = await removeTeamMember(id, session.user.id, session.user.id);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
