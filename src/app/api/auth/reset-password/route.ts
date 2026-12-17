import { z } from "zod";
import { resetPassword } from "@/server/auth/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { getClientIp, handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";
import { enforceRateLimit } from "@/server/security/rate-limit";

const resetSchema = z.object({
  token: z.string().min(10, "Reset token is required."),
  password: z.string().min(10, "Password must be at least 10 characters.").max(128),
});

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await enforceRateLimit(`auth:reset:${getClientIp(request)}`, { limit: 10, windowMs: 15 * 60_000 });
    const { token, password } = await parseJsonBody(request, resetSchema);
    const result = await resetPassword(token, password);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
