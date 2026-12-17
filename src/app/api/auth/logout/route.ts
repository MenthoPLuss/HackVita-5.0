import { signOut } from "@/server/auth/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { handleRouteError, jsonOk } from "@/server/security/http";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await signOut();
    return jsonOk({ loggedOut: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
