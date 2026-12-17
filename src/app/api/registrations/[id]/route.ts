import { z } from "zod";
import { requireVerifiedParticipant } from "@/server/auth/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";
import { updateRegistrationDetails } from "@/server/registrations/service";

const patchRegSchema = z.object({
  participationMode: z.enum(["in_person", "remote"]).optional(),
  projectTrack: z.string().trim().max(80).nullable().optional(),
  ideaSummary: z.string().trim().max(1000).nullable().optional(),
  emergencyContactName: z.string().trim().max(80).nullable().optional(),
  emergencyContactPhone: z.string().trim().max(24).nullable().optional(),
});

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await requireVerifiedParticipant();
    const { id } = await ctx.params;
    const body = await parseJsonBody(request, patchRegSchema);
    const registration = await updateRegistrationDetails({
      registrationId: id,
      userId: session.user.id,
      ...body,
    });
    return jsonOk({ registration });
  } catch (err) {
    return handleRouteError(err);
  }
}
