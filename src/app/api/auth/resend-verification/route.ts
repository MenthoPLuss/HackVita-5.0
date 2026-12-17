import { requireAuth, resendVerificationEmail } from "@/server/auth/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { handleRouteError, jsonOk } from "@/server/security/http";
import { enforceRateLimit } from "@/server/security/rate-limit";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await requireAuth();
    await enforceRateLimit(`auth:resend:${session.user.id}`, { limit: 4, windowMs: 15 * 60_000 });
    const result = await resendVerificationEmail(session.user.id);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
