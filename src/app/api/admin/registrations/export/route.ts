import { generateRegistrationsCsv } from "@/server/admin/service";
import { requireOrganizer } from "@/server/auth/service";
import { getClientIp, handleRouteError } from "@/server/security/http";

export async function GET(request: Request) {
  try {
    const session = await requireOrganizer();
    const url = new URL(request.url);
    const csv = await generateRegistrationsCsv({
      actorUserId: session.user.id,
      status: url.searchParams.get("status") ?? undefined,
      mode: url.searchParams.get("mode") ?? undefined,
      ipAddress: getClientIp(request),
    });
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="hackvita-registrations-${new Date().toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
