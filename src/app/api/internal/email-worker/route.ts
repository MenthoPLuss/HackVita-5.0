import { getServerEnv } from "@/server/env";
import { processPendingEmailJobs } from "@/server/email/queue";
import { safeEqualHex, sha256Hex } from "@/server/security/crypto";
import { AppError, handleRouteError, jsonOk } from "@/server/security/http";

export async function POST(request: Request) {
  try {
    const { CRON_SECRET } = getServerEnv();
    const auth = request.headers.get("authorization") || "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
    if (!token || !safeEqualHex(sha256Hex(token), sha256Hex(CRON_SECRET))) {
      throw new AppError("UNAUTHORIZED", "Invalid worker authorization token.", 401);
    }
    const result = await processPendingEmailJobs(50);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
