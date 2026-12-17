import { exportUserData, requireAuth } from "@/server/auth/service";
import { handleRouteError, jsonOk } from "@/server/security/http";

export async function GET() {
  try {
    const session = await requireAuth();
    const data = await exportUserData(session.user.id);
    return jsonOk(data);
  } catch (err) {
    return handleRouteError(err);
  }
}
