import { z } from "zod";
import { confirmMfa, requireOrganizer } from "@/server/auth/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";

const schema = z.object({
  code: z.string().trim().min(6, "Enter the 6-digit authenticator code."),
});

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await requireOrganizer(undefined, { allowUnverifiedMfaSetup: true });
    const { code } = await parseJsonBody(request, schema);
    const result = await confirmMfa(session.user.id, session.sessionId, code);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
