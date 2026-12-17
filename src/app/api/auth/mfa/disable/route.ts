import { z } from "zod";
import { disableMfa, requireOrganizer } from "@/server/auth/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";

const schema = z.object({
  password: z.string().min(1, "Password confirmation is required."),
});

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await requireOrganizer();
    const { password } = await parseJsonBody(request, schema);
    const result = await disableMfa(session.user.id, password);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
