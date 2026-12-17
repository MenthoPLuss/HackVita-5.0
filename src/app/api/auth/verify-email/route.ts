import { z } from "zod";
import { verifyEmailToken } from "@/server/auth/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { getClientIp, handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";
import { enforceRateLimit } from "@/server/security/rate-limit";

const schema = z.object({
  token: z.string().min(10, "Verification token is required."),
});

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await enforceRateLimit(`auth:verify:${getClientIp(request)}`, { limit: 20, windowMs: 10 * 60_000 });
    const { token } = await parseJsonBody(request, schema);
    const result = await verifyEmailToken(token);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
