import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { getServerEnv } from "@/server/env";
import { safeEqualHex } from "@/server/security/crypto";
import type {
  CreateOrderInput,
  CreateOrderOutput,
  InitiateRefundInput,
  InitiateRefundOutput,
  ParsedWebhookEvent,
  PaymentProvider,
} from "./provider";

export class SandboxPaymentProvider implements PaymentProvider {
  readonly name = "sandbox" as const;

  async createOrder(input: CreateOrderInput): Promise<CreateOrderOutput> {
    const orderId = `order_sandbox_${Date.now()}_${randomBytes(4).toString("hex")}`;
    return {
      provider: "sandbox",
      providerMode: "sandbox",
      providerOrderId: orderId,
      checkoutPayload: {
        provider: "sandbox",
        mode: "sandbox",
        orderId,
        amountPaise: input.amountPaise,
        currency: input.currency,
        sandboxCheckoutUrl: `/dashboard/payment/sandbox/${encodeURIComponent(orderId)}`,
      },
    };
  }

  signPayload(rawBody: string): string {
    const { PAYMENT_WEBHOOK_SECRET } = getServerEnv();
    return createHmac("sha256", PAYMENT_WEBHOOK_SECRET).update(rawBody).digest("hex");
  }

  verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
    if (!signatureHeader) return false;
    const expected = this.signPayload(rawBody);
    return safeEqualHex(expected, signatureHeader);
  }

  parseWebhookEvent(rawBody: string): ParsedWebhookEvent {
    const body = JSON.parse(rawBody) as {
      eventId?: string;
      event?: string;
      orderId?: string;
      paymentId?: string;
      refundId?: string;
      amountPaise?: number;
      failureCode?: string;
      failureDescription?: string;
    };

    const eventId = body.eventId || `evt_sandbox_${body.orderId || "unknown"}_${body.event || "evt"}`;
    const event = body.event || "ignored";
    const sanitized = {
      eventId,
      event,
      orderId: body.orderId ?? null,
      paymentId: body.paymentId ?? null,
      amountPaise: body.amountPaise ?? null,
    };

    if (event === "payment.captured" && body.orderId && body.paymentId) {
      return {
        providerEventId: eventId,
        eventType: "payment.captured",
        providerOrderId: body.orderId,
        providerPaymentId: body.paymentId,
        amountPaise: body.amountPaise,
        sanitizedPayload: sanitized,
      };
    }
    if (event === "payment.failed" && body.orderId) {
      return {
        providerEventId: eventId,
        eventType: "payment.failed",
        providerOrderId: body.orderId,
        providerPaymentId: body.paymentId,
        failureCode: body.failureCode || "SANDBOX_FAILED",
        failureDescription: body.failureDescription || "Simulated payment failure",
        sanitizedPayload: sanitized,
      };
    }
    if (event === "payment.cancelled" && body.orderId) {
      return {
        providerEventId: eventId,
        eventType: "payment.cancelled",
        providerOrderId: body.orderId,
        providerPaymentId: body.paymentId,
        sanitizedPayload: sanitized,
      };
    }
    if (event === "refund.processed" && body.paymentId && body.refundId) {
      return {
        providerEventId: eventId,
        eventType: "refund.processed",
        providerPaymentId: body.paymentId,
        providerRefundId: body.refundId,
        amountPaise: body.amountPaise,
        sanitizedPayload: sanitized,
      };
    }

    return {
      providerEventId: eventId,
      eventType: "ignored",
      rawEventName: event,
      sanitizedPayload: sanitized,
    };
  }

  verifyCheckoutSignature(params: { orderId: string; paymentId: string; signature: string }): boolean {
    const { PAYMENT_WEBHOOK_SECRET } = getServerEnv();
    const expected = createHmac("sha256", PAYMENT_WEBHOOK_SECRET)
      .update(`${params.orderId}|${params.paymentId}`)
      .digest("hex");
    return safeEqualHex(expected, params.signature);
  }

  async initiateRefund(_input: InitiateRefundInput): Promise<InitiateRefundOutput> {
    return {
      providerRefundId: `rfnd_sandbox_${Date.now()}_${randomBytes(3).toString("hex")}`,
      status: "processed",
    };
  }
}
