import { z } from "zod";
import { requireVerifiedParticipant } from "@/server/auth/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";
import { createTeam, getPendingInvitationsForEmail, getUserTeams } from "@/server/teams/service";

const createTeamSchema = z.object({
  name: z.string().trim().min(2).max(64),
  isSolo: z.boolean().default(false),
});

export async function GET() {
  try {
    const session = await requireVerifiedParticipant();
    const [teams, pendingInvitations] = await Promise.all([
      getUserTeams(session.user.id),
      getPendingInvitationsForEmail(session.user.email),
    ]);
    return jsonOk({ teams, pendingInvitations });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await requireVerifiedParticipant();
    const body = await parseJsonBody(request, createTeamSchema);
    const team = await createTeam({
      userId: session.user.id,
      name: body.name,
      isSolo: body.isSolo,
    });
    return jsonOk({ team }, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
