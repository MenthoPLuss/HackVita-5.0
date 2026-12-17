import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import { getServerEnv } from "@/server/env";
import { enqueueEmailSafe } from "@/server/email/queue";
import { getEventSettingsRow } from "@/server/domain/public-config";
import { evaluateCheckoutState, evaluateLivePaymentReadiness } from "@/server/domain/readiness";
import { formatInrFromPaise } from "@/lib/public-config";
import { recordAuditLog } from "@/server/security/audit";
import { AppError } from "@/server/security/http";
import type { PaymentProvider } from "./provider";
import { RazorpayPaymentProvider } from "./razorpay-provider";
import { SandboxPaymentProvider } from "./sandbox-provider";

let testOverridePaymentProvider: PaymentProvider | null = null;

export function setPaymentProviderForTest(provider: PaymentProvider | null) {
  testOverridePaymentProvider = provider;
}

export function getPaymentProvider(explicitName?: string): PaymentProvider {
  if (testOverridePaymentProvider) return testOverridePaymentProvider;
  const { PAYMENT_PROVIDER } = getServerEnv();
  const target = explicitName || PAYMENT_PROVIDER;
  if (target === "razorpay") return new RazorpayPaymentProvider();
  return new SandboxPaymentProvider();
}

function generateReceiptNumber(): string {
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `HV5-RCPT-${rand}`;
}

export async function createPaymentOrderForRegistration(params: {
  registrationId: string;
  userId: string;
}) {
  const db = getDb();
  const settings = await getEventSettingsRow();
  if (!settings) {
    throw new AppError("SETTINGS_UNAVAILABLE", "Event settings are not initialized.", 503);
  }

  const checkoutState = evaluateCheckoutState(settings);
  if (checkoutState.state === "registration_closed") {
    throw new AppError("REGISTRATION_CLOSED", checkoutState.reason, 400);
  }
  if (checkoutState.state === "fee_unset_blocked") {
    throw new AppError("FEE_NOT_CONFIGURED", checkoutState.reason, 400);
  }
  if (checkoutState.state === "free") {
    throw new AppError("NO_PAYMENT_REQUIRED", "No registration fee is required for this event.", 400);
  }

  const env = getServerEnv();
  if (env.PAYMENT_MODE === "live" || env.PAYMENT_LIVE_MODE_ENABLED) {
    const liveReadiness = evaluateLivePaymentReadiness(settings, env);
    if (!liveReadiness.ready) {
      throw new AppError(
        "LIVE_PAYMENTS_NOT_READY",
        `Live payment mode blocked: missing ${liveReadiness.missing.join(", ")}.`,
        400,
      );
    }
  }

  const [reg] = await db
    .select()
    .from(schema.registrations)
    .where(eq(schema.registrations.id, params.registrationId))
    .limit(1);
  if (!reg) throw new AppError("REGISTRATION_NOT_FOUND", "Registration not found.", 404);

  const memberRows = await db
    .select({ userId: schema.teamMembers.userId })
    .from(schema.teamMembers)
    .where(eq(schema.teamMembers.teamId, reg.teamId));

  if (!memberRows.some((m) => m.userId === params.userId)) {
    throw new AppError("FORBIDDEN", "You are not a member of this registration's team.", 403);
  }
  if (reg.status === "confirmed") {
    throw new AppError("ALREADY_CONFIRMED", "Registration is already confirmed.", 409);
  }
  if (reg.status !== "awaiting_payment") {
    throw new AppError(
      "INVALID_REGISTRATION_STATUS",
      `Payment order can only be created when status is 'awaiting_payment' (current: '${reg.status}').`,
      400,
    );
  }

  // Server computes exact fee amount strictly from DB settings & verified member count.
  const memberCount = Math.max(1, memberRows.length);
  const serverAmountPaise =
    checkoutState.feeBasis === "per_participant"
      ? checkoutState.amountPerUnitPaise * memberCount
      : checkoutState.amountPerUnitPaise;

  // Reuse an open unpaid order with identical amount if one exists
  const [existingOpen] = await db
    .select()
    .from(schema.payments)
    .where(
      and(
        eq(schema.payments.registrationId, reg.id),
        eq(schema.payments.status, "created"),
        eq(schema.payments.amountPaise, serverAmountPaise),
      ),
    )
    .orderBy(desc(schema.payments.createdAt))
    .limit(1);

  const provider = getPaymentProvider();
  if (existingOpen && existingOpen.provider === provider.name) {
    return {
      payment: existingOpen,
      checkout: {
        provider: provider.name,
        mode: existingOpen.providerMode as "sandbox" | "live",
        orderId: existingOpen.providerOrderId,
        amountPaise: existingOpen.amountPaise,
        currency: existingOpen.currency,
        ...(provider.name === "razorpay" ? { publicKeyId: env.RAZORPAY_KEY_ID } : {}),
        ...(provider.name === "sandbox"
          ? { sandboxCheckoutUrl: `/dashboard/payment/sandbox/${encodeURIComponent(existingOpen.providerOrderId)}` }
          : {}),
      },
    };
  }

  const receiptNumber = generateReceiptNumber();
  const order = await provider.createOrder({
    amountPaise: serverAmountPaise,
    currency: "INR",
    receipt: receiptNumber,
    notes: {
      registrationId: reg.id,
      registrationCode: reg.registrationCode,
    },
  });

  const [payment] = await db
    .insert(schema.payments)
    .values({
      registrationId: reg.id,
      initiatedByUserId: params.userId,
      provider: order.provider,
      providerMode: order.providerMode,
      providerOrderId: order.providerOrderId,
      amountPaise: serverAmountPaise,
      currency: "INR",
      status: "created",
      receiptNumber,
    })
    .returning();

  return {
    payment,
    checkout: order.checkoutPayload,
  };
}

export async function processPaymentWebhook(params: {
  providerName: string;
  rawBody: string;
  signatureHeader: string | null;
}): Promise<{ status: "processed" | "duplicate_ignored" | "ignored" }> {
  if (params.providerName !== "sandbox" && params.providerName !== "razorpay") {
    throw new AppError("UNKNOWN_PROVIDER", "Unsupported payment provider.", 404);
  }

  const provider = getPaymentProvider(params.providerName);
  const signatureValid = provider.verifyWebhookSignature(params.rawBody, params.signatureHeader);
  if (!signatureValid) {
    throw new AppError("INVALID_WEBHOOK_SIGNATURE", "Webhook signature verification failed.", 401);
  }

  const parsed = provider.parseWebhookEvent(params.rawBody);
  const db = getDb();

  // Idempotency guard: if this exact providerEventId was already processed, exit cleanly
  const [existingEvt] = await db
    .select()
    .from(schema.paymentWebhookEvents)
    .where(
      and(
        eq(schema.paymentWebhookEvents.provider, provider.name),
        eq(schema.paymentWebhookEvents.providerEventId, parsed.providerEventId),
      ),
    )
    .limit(1);

  if (existingEvt?.processed) {
    return { status: "duplicate_ignored" };
  }

  if (!existingEvt) {
    await db.insert(schema.paymentWebhookEvents).values({
      provider: provider.name,
      providerEventId: parsed.providerEventId,
      eventType: parsed.eventType,
      signatureValid: true,
      processed: false,
      payloadSanitizedJson: parsed.sanitizedPayload,
    });
  }

  const now = new Date();
  const { APP_URL } = getServerEnv();

  if (parsed.eventType === "payment.captured") {
    const [payment] = await db
      .select()
      .from(schema.payments)
      .where(eq(schema.payments.providerOrderId, parsed.providerOrderId))
      .limit(1);

    if (payment) {
      if (parsed.amountPaise !== undefined && parsed.amountPaise !== payment.amountPaise) {
        await db
          .update(schema.paymentWebhookEvents)
          .set({
            errorMessage: `Amount mismatch: expected ${payment.amountPaise}, got ${parsed.amountPaise}`,
          })
          .where(
            and(
              eq(schema.paymentWebhookEvents.provider, provider.name),
              eq(schema.paymentWebhookEvents.providerEventId, parsed.providerEventId),
            ),
          );
        throw new AppError("PAYMENT_AMOUNT_MISMATCH", "Captured payment amount does not match order.", 400);
      }

      if (payment.status !== "captured" && payment.status !== "refunded") {
        await db.transaction(async (tx) => {
          await tx
            .update(schema.payments)
            .set({
              status: "captured",
              providerPaymentId: parsed.providerPaymentId,
              capturedAt: now,
              failureCode: null,
              failureDescription: null,
              updatedAt: now,
            })
            .where(eq(schema.payments.id, payment.id));

          await tx
            .update(schema.registrations)
            .set({
              status: "confirmed",
              confirmedAt: now,
              updatedAt: now,
            })
            .where(eq(schema.registrations.id, payment.registrationId));
        });

        const [reg] = await db
          .select()
          .from(schema.registrations)
          .where(eq(schema.registrations.id, payment.registrationId))
          .limit(1);
        const [team] = reg
          ? await db.select().from(schema.teams).where(eq(schema.teams.id, reg.teamId)).limit(1)
          : [];
        const [payer] = await db
          .select()
          .from(schema.users)
          .where(eq(schema.users.id, payment.initiatedByUserId))
          .limit(1);

        if (reg && payer) {
          await enqueueEmailSafe({
            templateKey: "payment_receipt",
            to: payer.email,
            recipientUserId: payer.id,
            variables: {
              name: payer.name,
              registrationCode: reg.registrationCode,
              receiptNumber: payment.receiptNumber,
              amountDisplay: formatInrFromPaise(payment.amountPaise),
              orderId: payment.providerOrderId,
              paymentId: parsed.providerPaymentId,
              paidAt: now.toISOString(),
              receiptUrl: `${APP_URL}/dashboard/receipt/${payment.id}`,
            },
          });
          await enqueueEmailSafe({
            templateKey: "registration_confirmed",
            to: payer.email,
            recipientUserId: payer.id,
            variables: {
              name: payer.name,
              teamName: team?.name || "Your team",
              registrationCode: reg.registrationCode,
              mode: reg.participationMode,
              eventTiming: "HackVita 5.0",
              dashboardUrl: `${APP_URL}/dashboard`,
            },
          });
        }
      }
    }
  } else if (parsed.eventType === "payment.failed" || parsed.eventType === "payment.cancelled") {
    const [payment] = await db
      .select()
      .from(schema.payments)
      .where(eq(schema.payments.providerOrderId, parsed.providerOrderId))
      .limit(1);

    if (payment && payment.status !== "captured" && payment.status !== "refunded") {
      const nextPayStatus = parsed.eventType === "payment.cancelled" ? "cancelled" : "failed";
      await db
        .update(schema.payments)
        .set({
          status: nextPayStatus,
          providerPaymentId: parsed.providerPaymentId ?? payment.providerPaymentId,
          failureCode: parsed.eventType === "payment.failed" ? parsed.failureCode ?? "FAILED" : "CANCELLED",
          failureDescription:
            parsed.eventType === "payment.failed"
              ? parsed.failureDescription ?? "Payment failed"
              : "Payment cancelled by user",
          updatedAt: now,
        })
        .where(eq(schema.payments.id, payment.id));

      const [reg] = await db
        .select()
        .from(schema.registrations)
        .where(eq(schema.registrations.id, payment.registrationId))
        .limit(1);
      const [payer] = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.id, payment.initiatedByUserId))
        .limit(1);

      if (reg && payer) {
        await enqueueEmailSafe({
          templateKey: "payment_failed",
          to: payer.email,
          recipientUserId: payer.id,
          variables: {
            name: payer.name,
            registrationCode: reg.registrationCode,
            reason:
              parsed.eventType === "payment.failed"
                ? parsed.failureDescription || "Payment declined"
                : "Checkout cancelled",
            retryUrl: `${APP_URL}/dashboard/payment`,
          },
        });
      }
    }
  } else if (parsed.eventType === "refund.processed") {
    const [payment] = await db
      .select()
      .from(schema.payments)
      .where(eq(schema.payments.providerPaymentId, parsed.providerPaymentId))
      .limit(1);

    if (payment) {
      await db
        .update(schema.payments)
        .set({ status: "refunded", updatedAt: now })
        .where(eq(schema.payments.id, payment.id));
      await db
        .update(schema.refunds)
        .set({ status: "processed", processedAt: now })
        .where(eq(schema.refunds.providerRefundId, parsed.providerRefundId));
    }
  }

  await db
    .update(schema.paymentWebhookEvents)
    .set({ processed: true, processedAt: now })
    .where(
      and(
        eq(schema.paymentWebhookEvents.provider, provider.name),
        eq(schema.paymentWebhookEvents.providerEventId, parsed.providerEventId),
      ),
    );

  return { status: parsed.eventType === "ignored" ? "ignored" : "processed" };
}

export async function initiateOrganizerRefund(params: {
  paymentId: string;
  amountPaise?: number;
  reason: string;
  actorUserId: string;
  ipAddress?: string;
}) {
  const db = getDb();
  const [payment] = await db
    .select()
    .from(schema.payments)
    .where(eq(schema.payments.id, params.paymentId))
    .limit(1);
  if (!payment) throw new AppError("PAYMENT_NOT_FOUND", "Payment record not found.", 404);
  if (payment.status !== "captured") {
    throw new AppError("PAYMENT_NOT_CAPTURED", "Only captured payments can be refunded.", 400);
  }
  if (!payment.providerPaymentId) {
    throw new AppError("MISSING_PROVIDER_PAYMENT_ID", "Payment has no provider payment ID.", 400);
  }

  const existingRefunds = await db
    .select()
    .from(schema.refunds)
    .where(eq(schema.refunds.paymentId, payment.id));
  const alreadyRefunded = existingRefunds
    .filter((r) => r.status !== "failed")
    .reduce((sum, r) => sum + r.amountPaise, 0);

  const requestedAmount = params.amountPaise ?? payment.amountPaise - alreadyRefunded;
  if (requestedAmount <= 0 || requestedAmount > payment.amountPaise - alreadyRefunded) {
    throw new AppError("INVALID_REFUND_AMOUNT", "Refund amount exceeds remaining captured balance.", 400);
  }

  const provider = getPaymentProvider(payment.provider);
  const result = await provider.initiateRefund({
    providerPaymentId: payment.providerPaymentId,
    amountPaise: requestedAmount,
    reason: params.reason,
  });

  const now = new Date();
  const [refund] = await db
    .insert(schema.refunds)
    .values({
      paymentId: payment.id,
      providerRefundId: result.providerRefundId,
      amountPaise: requestedAmount,
      reason: params.reason.trim(),
      status: result.status,
      initiatedByUserId: params.actorUserId,
      processedAt: result.status === "processed" ? now : null,
    })
    .returning();

  const totalRefunded = alreadyRefunded + requestedAmount;
  const fullRefund = totalRefunded >= payment.amountPaise;

  await db
    .update(schema.payments)
    .set({
      status: fullRefund ? (result.status === "processed" ? "refunded" : "refund_pending") : payment.status,
      updatedAt: now,
    })
    .where(eq(schema.payments.id, payment.id));

  if (fullRefund) {
    await db
      .update(schema.registrations)
      .set({
        status: "cancelled",
        cancelledAt: now,
        cancellationReason: `Refunded: ${params.reason.trim()}`,
        updatedAt: now,
      })
      .where(eq(schema.registrations.id, payment.registrationId));

    await db
      .update(schema.registrationParticipants)
      .set({ isActive: false })
      .where(eq(schema.registrationParticipants.registrationId, payment.registrationId));
  }

  await recordAuditLog({
    actorUserId: params.actorUserId,
    action: "payment.refund.initiated",
    targetType: "payment",
    targetId: payment.id,
    metadata: {
      refundId: refund.id,
      amountPaise: requestedAmount,
      reason: params.reason,
    },
    ipAddress: params.ipAddress,
  });

  const [payer] = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.id, payment.initiatedByUserId))
    .limit(1);
  const [reg] = await db
    .select()
    .from(schema.registrations)
    .where(eq(schema.registrations.id, payment.registrationId))
    .limit(1);

  if (payer && reg) {
    await enqueueEmailSafe({
      templateKey: "cancellation_refund",
      to: payer.email,
      recipientUserId: payer.id,
      variables: {
        name: payer.name,
        registrationCode: reg.registrationCode,
        status: result.status === "processed" ? "refunded" : "refund_pending",
        details: `Refund of ${formatInrFromPaise(requestedAmount)} initiated (${params.reason.trim()}).`,
      },
    });
  }

  return refund;
}

export async function getAuthorizedPaymentReceipt(params: {
  paymentId: string;
  requesterUserId: string;
  requesterRole: "participant" | "organizer" | "super_admin";
}) {
  const db = getDb();
  const [payment] = await db
    .select()
    .from(schema.payments)
    .where(eq(schema.payments.id, params.paymentId))
    .limit(1);
  if (!payment) throw new AppError("PAYMENT_NOT_FOUND", "Receipt not found.", 404);

  const [reg] = await db
    .select()
    .from(schema.registrations)
    .where(eq(schema.registrations.id, payment.registrationId))
    .limit(1);
  if (!reg) throw new AppError("REGISTRATION_NOT_FOUND", "Registration not found.", 404);

  const isOrganizer = params.requesterRole === "organizer" || params.requesterRole === "super_admin";
  if (!isOrganizer) {
    const members = await db
      .select({ userId: schema.teamMembers.userId })
      .from(schema.teamMembers)
      .where(eq(schema.teamMembers.teamId, reg.teamId));
    if (!members.some((m) => m.userId === params.requesterUserId)) {
      throw new AppError("FORBIDDEN", "You do not have access to this receipt.", 403);
    }
  }

  const [team] = await db.select().from(schema.teams).where(eq(schema.teams.id, reg.teamId)).limit(1);
  const settings = await getEventSettingsRow();
  const refunds = await db.select().from(schema.refunds).where(eq(schema.refunds.paymentId, payment.id));

  return {
    payment,
    registration: reg,
    teamName: team?.name || "Team",
    refundPolicyMarkdown: settings?.refundPolicyMarkdown ?? null,
    refunds,
  };
}
