import { requireAuth } from "@/server/auth/service";
import { getAuthorizedPaymentReceipt } from "@/server/payments/service";
import { handleRouteError, jsonOk } from "@/server/security/http";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAuth();
    const { id } = await ctx.params;
    const receipt = await getAuthorizedPaymentReceipt({
      paymentId: id,
      requesterUserId: session.user.id,
      requesterRole: session.user.role,
    });
    return jsonOk(receipt);
  } catch (err) {
    return handleRouteError(err);
  }
}
