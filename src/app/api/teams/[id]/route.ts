import { z } from "zod";
import { requireVerifiedParticipant } from "@/server/auth/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";
import { updateTeam } from "@/server/teams/service";

const updateSchema = z.object({
  name: z.string().trim().min(2).max(64).optional(),
  isSolo: z.boolean().optional(),
});

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await requireVerifiedParticipant();
    const { id } = await ctx.params;
    const body = await parseJsonBody(request, updateSchema);
    const team = await updateTeam({
      teamId: id,
      actorUserId: session.user.id,
      name: body.name,
      isSolo: body.isSolo,
    });
    return jsonOk({ team });
  } catch (err) {
    return handleRouteError(err);
  }
}
