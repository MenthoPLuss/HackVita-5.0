import { z } from "zod";
import { deleteUserAccount, requireAuth } from "@/server/auth/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";

const deleteSchema = z.object({
  password: z.string().min(1, "Enter your current password to confirm account deletion."),
});

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await requireAuth();
    const { password } = await parseJsonBody(request, deleteSchema);
    const result = await deleteUserAccount(session.user.id, password);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
