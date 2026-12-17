import { z } from "zod";
import { requestPasswordReset } from "@/server/auth/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { getClientIp, handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";
import { enforceRateLimit } from "@/server/security/rate-limit";

const forgotSchema = z.object({
  email: z.string().trim().email("Valid email address is required."),
});

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const ip = getClientIp(request);
    await enforceRateLimit(`auth:forgot:${ip}`, { limit: 6, windowMs: 15 * 60_000 });
    const { email } = await parseJsonBody(request, forgotSchema);
    await requestPasswordReset(email);
    return jsonOk({
      message: "If an account exists for that email, a password reset link has been queued.",
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
