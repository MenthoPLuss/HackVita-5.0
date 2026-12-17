import { getCurrentSession } from "@/server/auth/service";
import { handleRouteError, jsonOk } from "@/server/security/http";

export async function GET() {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return jsonOk({ authenticated: false, user: null });
    }
    return jsonOk({
      authenticated: true,
      mfaVerified: Boolean(session.mfaVerifiedAt),
      user: session.user,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
