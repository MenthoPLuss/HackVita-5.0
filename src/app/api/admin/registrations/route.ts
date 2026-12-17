import { listAdminRegistrations } from "@/server/admin/service";
import { requireOrganizer } from "@/server/auth/service";
import { handleRouteError, jsonOk } from "@/server/security/http";

export async function GET(request: Request) {
  try {
    await requireOrganizer();
    const url = new URL(request.url);
    const rows = await listAdminRegistrations({
      status: url.searchParams.get("status") ?? undefined,
      mode: url.searchParams.get("mode") ?? undefined,
      query: url.searchParams.get("q") ?? undefined,
    });
    return jsonOk({ registrations: rows });
  } catch (err) {
    return handleRouteError(err);
  }
}
