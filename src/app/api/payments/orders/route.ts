import { z } from "zod";
import { requireVerifiedParticipant } from "@/server/auth/service";
import { createPaymentOrderForRegistration } from "@/server/payments/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";
import { enforceRateLimit } from "@/server/security/rate-limit";

const orderSchema = z.object({
  registrationId: z.string().uuid(),
});

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await requireVerifiedParticipant();
    await enforceRateLimit(`pay:order:${session.user.id}`, { limit: 15, windowMs: 15 * 60_000 });
    const { registrationId } = await parseJsonBody(request, orderSchema);
    const result = await createPaymentOrderForRegistration({
      registrationId,
      userId: session.user.id,
    });
    return jsonOk(result, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
