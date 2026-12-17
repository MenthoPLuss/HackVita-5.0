import { requireOrganizer, setupMfa } from "@/server/auth/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { handleRouteError, jsonOk } from "@/server/security/http";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await requireOrganizer(undefined, { allowUnverifiedMfaSetup: true });
    const result = await setupMfa(session.user.id);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
