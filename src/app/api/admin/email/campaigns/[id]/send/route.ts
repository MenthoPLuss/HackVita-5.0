import { requireOrganizer } from "@/server/auth/service";
import { dispatchCampaign, processPendingEmailJobs } from "@/server/email/queue";
import { assertSameOrigin } from "@/server/security/csrf";
import { handleRouteError, jsonOk } from "@/server/security/http";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await requireOrganizer();
    const { id } = await ctx.params;
    const dispatched = await dispatchCampaign(id, session.user.id);
    const processed = await processPendingEmailJobs(50);
    return jsonOk({ dispatched, processed });
  } catch (err) {
    return handleRouteError(err);
  }
}
