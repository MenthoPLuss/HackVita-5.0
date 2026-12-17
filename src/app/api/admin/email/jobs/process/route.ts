import { requireOrganizer } from "@/server/auth/service";
import { processPendingEmailJobs } from "@/server/email/queue";
import { assertSameOrigin } from "@/server/security/csrf";
import { handleRouteError, jsonOk } from "@/server/security/http";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await requireOrganizer();
    const result = await processPendingEmailJobs(50);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
