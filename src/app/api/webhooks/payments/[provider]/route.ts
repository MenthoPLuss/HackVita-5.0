import { processPaymentWebhook } from "@/server/payments/service";
import { handleRouteError, jsonOk } from "@/server/security/http";

export async function POST(request: Request, ctx: { params: Promise<{ provider: string }> }) {
  try {
    const { provider } = await ctx.params;
    const rawBody = await request.text();
    const signatureHeader =
      request.headers.get("x-razorpay-signature") ?? request.headers.get("x-hackvita-signature");
    const result = await processPaymentWebhook({
      providerName: provider,
      rawBody,
      signatureHeader,
    });
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
