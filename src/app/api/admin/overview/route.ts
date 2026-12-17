import { getAdminOverview } from "@/server/admin/service";
import { requireOrganizer } from "@/server/auth/service";
import { handleRouteError, jsonOk } from "@/server/security/http";

export async function GET() {
  try {
    await requireOrganizer();
    const overview = await getAdminOverview();
    return jsonOk(overview);
  } catch (err) {
    return handleRouteError(err);
  }
}
