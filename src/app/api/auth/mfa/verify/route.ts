import { z } from "zod";
import { requireAuth, verifySessionMfa } from "@/server/auth/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";
import { enforceRateLimit } from "@/server/security/rate-limit";

const schema = z.object({
  code: z.string().trim().min(6, "Enter your 6-digit code or recovery code."),
});

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await requireAuth();
    await enforceRateLimit(`auth:mfa:${session.user.id}`, { limit: 10, windowMs: 10 * 60_000 });
    const { code } = await parseJsonBody(request, schema);
    const result = await verifySessionMfa(session.user.id, session.sessionId, code);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
