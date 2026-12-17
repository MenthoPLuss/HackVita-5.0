import { z } from "zod";
import { requireVerifiedParticipant } from "@/server/auth/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";
import { enforceRateLimit } from "@/server/security/rate-limit";
import { inviteTeamMember } from "@/server/teams/service";

const inviteSchema = z.object({
  email: z.string().trim().email("Enter a valid teammate email address."),
});

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await requireVerifiedParticipant();
    await enforceRateLimit(`team:invite:${session.user.id}`, { limit: 20, windowMs: 15 * 60_000 });
    const { id } = await ctx.params;
    const { email } = await parseJsonBody(request, inviteSchema);
    const result = await inviteTeamMember({
      teamId: id,
      actorUserId: session.user.id,
      invitedEmail: email,
    });
    return jsonOk(result, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
