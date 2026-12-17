import "server-only";
import { createHmac } from "node:crypto";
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

export class RazorpayPaymentProvider implements PaymentProvider {
  readonly name = "razorpay" as const;

  private getCredentials(requireLiveApproved = false) {
    const env = getServerEnv();
    if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
      throw new Error("Razorpay credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured.");
    }
    const isLiveKey = env.RAZORPAY_KEY_ID.startsWith("rzp_live_");
    if (isLiveKey && (!env.PAYMENT_LIVE_MODE_ENABLED || env.PAYMENT_MODE !== "live" || !requireLiveApproved)) {
      throw new Error("Live Razorpay keys cannot be used unless live payment mode is explicitly approved.");
    }
    return {
      keyId: env.RAZORPAY_KEY_ID,
      keySecret: env.RAZORPAY_KEY_SECRET,
      webhookSecret: env.RAZORPAY_WEBHOOK_SECRET || "",
      mode: env.PAYMENT_MODE === "live" && env.PAYMENT_LIVE_MODE_ENABLED ? ("live" as const) : ("sandbox" as const),
    };
  }

  async createOrder(input: CreateOrderInput): Promise<CreateOrderOutput> {
    const env = getServerEnv();
    const creds = this.getCredentials(env.PAYMENT_MODE === "live" && env.PAYMENT_LIVE_MODE_ENABLED);
    const basicAuth = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString("base64");

    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: input.amountPaise,
        currency: input.currency,
        receipt: input.receipt,
        notes: input.notes,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Razorpay order creation failed (${res.status}): ${errText.slice(0, 200)}`);
    }

    const order = (await res.json()) as { id: string; amount: number; currency: string };
    return {
      provider: "razorpay",
      providerMode: creds.mode,
      providerOrderId: order.id,
      checkoutPayload: {
        provider: "razorpay",
        mode: creds.mode,
        orderId: order.id,
        amountPaise: order.amount,
        currency: order.currency,
        publicKeyId: creds.keyId,
      },
    };
  }

  verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
    if (!signatureHeader) return false;
    const { RAZORPAY_WEBHOOK_SECRET } = getServerEnv();
    if (!RAZORPAY_WEBHOOK_SECRET) return false;
    const expected = createHmac("sha256", RAZORPAY_WEBHOOK_SECRET).update(rawBody).digest("hex");
    return safeEqualHex(expected, signatureHeader);
  }

  parseWebhookEvent(rawBody: string): ParsedWebhookEvent {
    const body = JSON.parse(rawBody) as {
      id?: string;
      event?: string;
      created_at?: number;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            amount?: number;
            error_code?: string;
            error_description?: string;
          };
        };
        refund?: {
          entity?: {
            id?: string;
            payment_id?: string;
            amount?: number;
          };
        };
      };
    };

    const eventName = body.event || "ignored";
    const payEntity = body.payload?.payment?.entity;
    const rfndEntity = body.payload?.refund?.entity;
    const providerEventId =
      body.id ||
      `rzp_${eventName}_${payEntity?.id || rfndEntity?.id || payEntity?.order_id || body.created_at || "evt"}`;

    const sanitizedPayload = {
      event: eventName,
      paymentId: payEntity?.id ?? null,
      orderId: payEntity?.order_id ?? null,
      refundId: rfndEntity?.id ?? null,
      amount: payEntity?.amount ?? rfndEntity?.amount ?? null,
    };

    if (eventName === "payment.captured" && payEntity?.order_id && payEntity?.id) {
      return {
        providerEventId,
        eventType: "payment.captured",
        providerOrderId: payEntity.order_id,
        providerPaymentId: payEntity.id,
        amountPaise: payEntity.amount,
        sanitizedPayload,
      };
    }
    if (eventName === "payment.failed" && payEntity?.order_id) {
      return {
        providerEventId,
        eventType: "payment.failed",
        providerOrderId: payEntity.order_id,
        providerPaymentId: payEntity.id,
        failureCode: payEntity.error_code,
        failureDescription: payEntity.error_description,
        sanitizedPayload,
      };
    }
    if (eventName === "refund.processed" && rfndEntity?.payment_id && rfndEntity?.id) {
      return {
        providerEventId,
        eventType: "refund.processed",
        providerPaymentId: rfndEntity.payment_id,
        providerRefundId: rfndEntity.id,
        amountPaise: rfndEntity.amount,
        sanitizedPayload,
      };
    }

    return {
      providerEventId,
      eventType: "ignored",
      rawEventName: eventName,
      sanitizedPayload,
    };
  }

  verifyCheckoutSignature(params: { orderId: string; paymentId: string; signature: string }): boolean {
    const { RAZORPAY_KEY_SECRET } = getServerEnv();
    if (!RAZORPAY_KEY_SECRET) return false;
    const expected = createHmac("sha256", RAZORPAY_KEY_SECRET)
      .update(`${params.orderId}|${params.paymentId}`)
      .digest("hex");
    return safeEqualHex(expected, params.signature);
  }

  async initiateRefund(input: InitiateRefundInput): Promise<InitiateRefundOutput> {
    const env = getServerEnv();
    const creds = this.getCredentials(env.PAYMENT_MODE === "live" && env.PAYMENT_LIVE_MODE_ENABLED);
    const basicAuth = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString("base64");

    const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(input.providerPaymentId)}/refund`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: input.amountPaise,
        notes: { reason: input.reason.slice(0, 200) },
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Razorpay refund failed (${res.status}): ${errText.slice(0, 200)}`);
    }

    const data = (await res.json()) as { id: string; status?: string };
    return {
      providerRefundId: data.id,
      status: data.status === "processed" ? "processed" : "pending",
    };
  }
}
