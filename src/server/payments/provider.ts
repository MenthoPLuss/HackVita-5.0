import "server-only";

export interface CreateOrderInput {
  amountPaise: number;
  currency: "INR";
  receipt: string;
  notes: Record<string, string>;
}

export interface CreateOrderOutput {
  provider: "sandbox" | "razorpay";
  providerMode: "sandbox" | "live";
  providerOrderId: string;
  checkoutPayload: {
    provider: "sandbox" | "razorpay";
    mode: "sandbox" | "live";
    orderId: string;
    amountPaise: number;
    currency: string;
    publicKeyId?: string;
    sandboxCheckoutUrl?: string;
  };
}

export type ParsedWebhookEvent =
  | {
      providerEventId: string;
      eventType: "payment.captured";
      providerOrderId: string;
      providerPaymentId: string;
      amountPaise?: number;
      sanitizedPayload: Record<string, unknown>;
    }
  | {
      providerEventId: string;
      eventType: "payment.failed";
      providerOrderId: string;
      providerPaymentId?: string;
      failureCode?: string;
      failureDescription?: string;
      sanitizedPayload: Record<string, unknown>;
    }
  | {
      providerEventId: string;
      eventType: "payment.cancelled";
      providerOrderId: string;
      providerPaymentId?: string;
      sanitizedPayload: Record<string, unknown>;
    }
  | {
      providerEventId: string;
      eventType: "refund.processed";
      providerPaymentId: string;
      providerRefundId: string;
      amountPaise?: number;
      sanitizedPayload: Record<string, unknown>;
    }
  | {
      providerEventId: string;
      eventType: "ignored";
      rawEventName: string;
      sanitizedPayload: Record<string, unknown>;
    };

export interface InitiateRefundInput {
  providerPaymentId: string;
  amountPaise: number;
  reason: string;
}

export interface InitiateRefundOutput {
  providerRefundId: string;
  status: "pending" | "processed";
}

export interface PaymentProvider {
  readonly name: "sandbox" | "razorpay";
  createOrder(input: CreateOrderInput): Promise<CreateOrderOutput>;
  verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean;
  parseWebhookEvent(rawBody: string): ParsedWebhookEvent;
  verifyCheckoutSignature(params: {
    orderId: string;
    paymentId: string;
    signature: string;
  }): boolean;
  initiateRefund(input: InitiateRefundInput): Promise<InitiateRefundOutput>;
}
