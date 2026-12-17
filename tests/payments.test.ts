import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { signUp, verifyEmailToken } from "@/server/auth/service";
import { createTeam, inviteTeamMember, respondToInvitation } from "@/server/teams/service";
import { createDraftRegistration, submitRegistration } from "@/server/registrations/service";
import {
  createPaymentOrderForRegistration,
  getAuthorizedPaymentReceipt,
  initiateOrganizerRefund,
  processPaymentWebhook,
} from "@/server/payments/service";
import { SandboxPaymentProvider } from "@/server/payments/sandbox-provider";
import { schema } from "@/server/db";
import { confirmEventSettingsForRegistration, setupTestDb } from "./helpers/test-db";

async function setupPaidAwaitingRegistration(tdb: Awaited<ReturnType<typeof setupTestDb>>) {
  await confirmEventSettingsForRegistration(tdb.db, {
    feeRequired: true,
    feeAmountPaise: 25000, // ₹250
    feeCurrency: "INR",
    feeBasis: "per_participant",
  });

  const s1 = await signUp({ email: "pay1@example.org", name: "Pay One", password: "Password!123" });
  await verifyEmailToken(s1.verificationTokenForTest!);
  const s2 = await signUp({ email: "pay2@example.org", name: "Pay Two", password: "Password!123" });
  await verifyEmailToken(s2.verificationTokenForTest!);

  const team = await createTeam({ userId: s1.user.id, name: "Paid Squad", isSolo: false });
  const inv = await inviteTeamMember({
    teamId: team.id,
    actorUserId: s1.user.id,
    invitedEmail: s2.user.email,
  });
  await respondToInvitation({
    tokenOrId: inv.tokenForTest!,
    responderUserId: s2.user.id,
    decision: "accept",
  });

  const draft = await createDraftRegistration({
    teamId: team.id,
    userId: s1.user.id,
    participationMode: "in_person",
  });
  const submitted = await submitRegistration({
    registrationId: draft.id,
    userId: s1.user.id,
    acceptTerms: true,
    acceptPrivacy: true,
  });
  expect(submitted.status).toBe("awaiting_payment");
  return { leader: s1.user, registration: submitted };
}

describe("Server-Calculated Payments, Signed Webhooks, Idempotency & Refunds", () => {
  it("computes INR order amount on server, rejects invalid signatures, handles failed & captured webhooks idempotently, and supports refunds", async () => {
    const tdb = await setupTestDb();
    try {
      const { leader, registration } = await setupPaidAwaitingRegistration(tdb);
      const { payment } = await createPaymentOrderForRegistration({
        registrationId: registration.id,
        userId: leader.id,
      });

      // 2 participants * ₹250 (25000 paise) = 50000 paise
      expect(payment.amountPaise).toBe(50000);
      expect(payment.currency).toBe("INR");
      expect(payment.providerMode).toBe("sandbox");

      const sandbox = new SandboxPaymentProvider();

      // 1. Invalid signature must fail without confirming registration
      const badBody = JSON.stringify({
        eventId: "evt_bad_1",
        event: "payment.captured",
        orderId: payment.providerOrderId,
        paymentId: "pay_bad_1",
        amountPaise: 50000,
      });
      await expect(
        processPaymentWebhook({
          providerName: "sandbox",
          rawBody: badBody,
          signatureHeader: "deadbeef",
        }),
      ).rejects.toThrow(/signature verification failed/i);

      // 2. Failed payment webhook marks payment failed and keeps registration awaiting_payment
      const failBody = JSON.stringify({
        eventId: "evt_fail_1",
        event: "payment.failed",
        orderId: payment.providerOrderId,
        failureCode: "GATEWAY_DECLINED",
        failureDescription: "Card declined in sandbox",
      });
      await processPaymentWebhook({
        providerName: "sandbox",
        rawBody: failBody,
        signatureHeader: sandbox.signPayload(failBody),
      });

      const [afterFailReg] = await tdb.db
        .select()
        .from(schema.registrations)
        .where(eq(schema.registrations.id, registration.id));
      expect(afterFailReg.status).toBe("awaiting_payment");

      // 3. Valid captured webhook confirms registration
      const capBody = JSON.stringify({
        eventId: "evt_cap_1",
        event: "payment.captured",
        orderId: payment.providerOrderId,
        paymentId: "pay_sandbox_valid_1",
        amountPaise: 50000,
      });
      const capSig = sandbox.signPayload(capBody);
      const firstResult = await processPaymentWebhook({
        providerName: "sandbox",
        rawBody: capBody,
        signatureHeader: capSig,
      });
      expect(firstResult.status).toBe("processed");

      // 4. Replayed/duplicate webhook is ignored idempotently
      const replayResult = await processPaymentWebhook({
        providerName: "sandbox",
        rawBody: capBody,
        signatureHeader: capSig,
      });
      expect(replayResult.status).toBe("duplicate_ignored");

      const [confirmedReg] = await tdb.db
        .select()
        .from(schema.registrations)
        .where(eq(schema.registrations.id, registration.id));
      expect(confirmedReg.status).toBe("confirmed");

      // Receipt includes approved fee & refund policy
      const receipt = await getAuthorizedPaymentReceipt({
        paymentId: payment.id,
        requesterUserId: leader.id,
        requesterRole: "participant",
      });
      expect(receipt.payment.status).toBe("captured");
      expect(receipt.refundPolicyMarkdown).toContain("Refund Policy");

      // 5. Organizer refund cancels registration and marks payment refunded
      const org = await signUp({ email: "orgpay@example.org", name: "Org", password: "OrganizerPass!123" });
      await tdb.db.update(schema.users).set({ role: "organizer" }).where(eq(schema.users.id, org.user.id));

      const refund = await initiateOrganizerRefund({
        paymentId: payment.id,
        reason: "Participant requested withdrawal within policy window",
        actorUserId: org.user.id,
      });
      expect(refund.status).toBe("processed");

      const [refundedPay] = await tdb.db
        .select()
        .from(schema.payments)
        .where(eq(schema.payments.id, payment.id));
      expect(refundedPay.status).toBe("refunded");
    } finally {
      await tdb.close();
    }
  });
});
