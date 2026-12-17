import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireVerifiedParticipant } from "@/server/auth/service";
import { getDb, schema } from "@/server/db";
import { getServerEnv } from "@/server/env";
import { SandboxPaymentProvider } from "@/server/payments/sandbox-provider";
import { processPaymentWebhook } from "@/server/payments/service";
import { assertSameOrigin } from "@/server/security/csrf";
import { AppError, handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";

const simSchema = z.object({
  orderId: z.string().min(4),
  outcome: z.enum(["captured", "failed", "cancelled", "duplicate_replay"]),
  eventId: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const env = getServerEnv();
    if (env.PAYMENT_PROVIDER !== "sandbox" || env.PAYMENT_MODE !== "sandbox" || env.PAYMENT_LIVE_MODE_ENABLED) {
      throw new AppError("SANDBOX_DISABLED", "Sandbox checkout simulator is disabled outside sandbox mode.", 403);
    }

    const session = await requireVerifiedParticipant();
    const body = await parseJsonBody(request, simSchema);
    const db = getDb();

    const [payment] = await db
      .select()
      .from(schema.payments)
      .where(eq(schema.payments.providerOrderId, body.orderId))
      .limit(1);
    if (!payment) {
      throw new AppError("PAYMENT_NOT_FOUND", "Sandbox order not found.", 404);
    }
    const [reg] = await db
      .select()
      .from(schema.registrations)
      .where(eq(schema.registrations.id, payment.registrationId))
      .limit(1);
    if (!reg) throw new AppError("REGISTRATION_NOT_FOUND", "Registration not found.", 404);

    const members = await db
      .select({ userId: schema.teamMembers.userId })
      .from(schema.teamMembers)
      .where(eq(schema.teamMembers.teamId, reg.teamId));

    const isOrganizer = session.user.role === "organizer" || session.user.role === "super_admin";
    if (!isOrganizer && !members.some((m) => m.userId === session.user.id)) {
      throw new AppError("FORBIDDEN", "You do not own this payment order.", 403);
    }

    const sandbox = new SandboxPaymentProvider();
    const eventName =
      body.outcome === "failed"
        ? "payment.failed"
        : body.outcome === "cancelled"
          ? "payment.cancelled"
          : "payment.captured";

    const rawPayload = JSON.stringify({
      eventId:
        body.eventId ||
        (body.outcome === "duplicate_replay"
          ? `evt_sandbox_replay_${payment.providerOrderId}`
          : `evt_sandbox_${Date.now()}`),
      event: eventName,
      orderId: payment.providerOrderId,
      paymentId: payment.providerPaymentId || `pay_sandbox_${Date.now()}`,
      amountPaise: payment.amountPaise,
      failureCode: body.outcome === "failed" ? "SANDBOX_DECLINED" : undefined,
      failureDescription: body.outcome === "failed" ? "Simulated sandbox decline" : undefined,
    });

    const signature = sandbox.signPayload(rawPayload);
    const result = await processPaymentWebhook({
      providerName: "sandbox",
      rawBody: rawPayload,
      signatureHeader: signature,
    });

    return jsonOk({ simulated: body.outcome, webhookResult: result });
  } catch (err) {
    return handleRouteError(err);
  }
}
