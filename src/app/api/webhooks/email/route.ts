import { handleEmailWebhook } from "@/server/email/queue";
import { handleRouteError, jsonOk } from "@/server/security/http";

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signatureHeader =
      request.headers.get("x-hackvita-email-signature") ?? request.headers.get("svix-signature");
    const result = await handleEmailWebhook(rawBody, signatureHeader);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
