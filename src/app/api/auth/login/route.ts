import { z } from "zod";
import { signIn } from "@/server/auth/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { getClientIp, handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";
import { enforceRateLimit } from "@/server/security/rate-limit";

const loginSchema = z.object({
  email: z.string().trim().email("Valid email is required."),
  password: z.string().min(1, "Password is required."),
});

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const ip = getClientIp(request);
    await enforceRateLimit(`auth:login:${ip}`, { limit: 15, windowMs: 10 * 60_000 });
    const body = await parseJsonBody(request, loginSchema);
    const result = await signIn({
      email: body.email,
      password: body.password,
      ipAddress: ip,
      userAgent: request.headers.get("user-agent") ?? undefined,
    });
    return jsonOk({
      user: result.user,
      mfaRequired: result.mfaRequired,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
