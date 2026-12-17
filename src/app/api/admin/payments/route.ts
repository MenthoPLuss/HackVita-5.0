import { desc, eq } from "drizzle-orm";
import { requireOrganizer } from "@/server/auth/service";
import { getDb, schema } from "@/server/db";
import { handleRouteError, jsonOk } from "@/server/security/http";

export async function GET() {
  try {
    await requireOrganizer();
    const db = getDb();
    const payments = await db
      .select({
        id: schema.payments.id,
        registrationId: schema.payments.registrationId,
        registrationCode: schema.registrations.registrationCode,
        provider: schema.payments.provider,
        providerMode: schema.payments.providerMode,
        providerOrderId: schema.payments.providerOrderId,
        providerPaymentId: schema.payments.providerPaymentId,
        amountPaise: schema.payments.amountPaise,
        currency: schema.payments.currency,
        status: schema.payments.status,
        receiptNumber: schema.payments.receiptNumber,
        capturedAt: schema.payments.capturedAt,
        createdAt: schema.payments.createdAt,
      })
      .from(schema.payments)
      .innerJoin(schema.registrations, eq(schema.payments.registrationId, schema.registrations.id))
      .orderBy(desc(schema.payments.createdAt))
      .limit(200);

    const webhooks = await db
      .select()
      .from(schema.paymentWebhookEvents)
      .orderBy(desc(schema.paymentWebhookEvents.receivedAt))
      .limit(100);

    const refunds = await db.select().from(schema.refunds).orderBy(desc(schema.refunds.createdAt)).limit(100);

    return jsonOk({ payments, webhooks, refunds });
  } catch (err) {
    return handleRouteError(err);
  }
}
