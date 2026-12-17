import { z } from "zod";
import { requireVerifiedParticipant } from "@/server/auth/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";
import { enforceRateLimit } from "@/server/security/rate-limit";
import { createDraftRegistration, getUserRegistrations } from "@/server/registrations/service";

const createRegSchema = z.object({
  teamId: z.string().uuid(),
  participationMode: z.enum(["in_person", "remote"]),
  projectTrack: z.string().trim().max(80).optional(),
  ideaSummary: z.string().trim().max(1000).optional(),
  emergencyContactName: z.string().trim().max(80).optional(),
  emergencyContactPhone: z.string().trim().max(24).optional(),
});

export async function GET() {
  try {
    const session = await requireVerifiedParticipant();
    const registrations = await getUserRegistrations(session.user.id);
    return jsonOk({ registrations });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await requireVerifiedParticipant();
    await enforceRateLimit(`reg:create:${session.user.id}`, { limit: 15, windowMs: 15 * 60_000 });
    const body = await parseJsonBody(request, createRegSchema);
    const registration = await createDraftRegistration({
      ...body,
      userId: session.user.id,
    });
    return jsonOk({ registration }, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
