import { getPublicEditions, getPublicEventConfig } from "@/server/domain/public-config";
import { handleRouteError, jsonOk } from "@/server/security/http";

export async function GET() {
  try {
    const [config, editions] = await Promise.all([getPublicEventConfig(), getPublicEditions()]);
    return jsonOk({ config, editions });
  } catch (err) {
    return handleRouteError(err);
  }
}
