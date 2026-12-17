import { z } from "zod";
import { requireVerifiedParticipant } from "@/server/auth/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";
import { enforceRateLimit } from "@/server/security/rate-limit";
import { submitRegistration } from "@/server/registrations/service";

const submitSchema = z.object({
  acceptTerms: z.boolean(),
  acceptPrivacy: z.boolean(),
});

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await requireVerifiedParticipant();
    await enforceRateLimit(`reg:submit:${session.user.id}`, { limit: 15, windowMs: 15 * 60_000 });
    const { id } = await ctx.params;
    const body = await parseJsonBody(request, submitSchema);
    const registration = await submitRegistration({
      registrationId: id,
      userId: session.user.id,
      acceptTerms: body.acceptTerms,
      acceptPrivacy: body.acceptPrivacy,
    });
    return jsonOk({ registration });
  } catch (err) {
    return handleRouteError(err);
  }
}
