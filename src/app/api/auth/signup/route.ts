import { z } from "zod";
import { signUp } from "@/server/auth/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { getClientIp, handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";
import { enforceRateLimit } from "@/server/security/rate-limit";

const signupSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(80),
  password: z.string().min(10, "Password must be at least 10 characters.").max(128),
  promotionalOptIn: z.boolean().optional(),
});

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const ip = getClientIp(request);
    await enforceRateLimit(`auth:signup:${ip}`, { limit: 10, windowMs: 15 * 60_000 });
    const body = await parseJsonBody(request, signupSchema);
    const result = await signUp({
      ...body,
      ipAddress: ip,
      userAgent: request.headers.get("user-agent") ?? undefined,
    });
    return jsonOk(result, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
