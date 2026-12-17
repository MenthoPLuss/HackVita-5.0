import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { signUp } from "@/server/auth/service";
import { enqueueEmail, handleEmailWebhook, processPendingEmailJobs } from "@/server/email/queue";
import { setEmailProviderForTest, type EmailProvider } from "@/server/email/provider";
import { createHmac } from "node:crypto";
import { getServerEnv } from "@/server/env";
import { schema } from "@/server/db";
import { setupTestDb } from "./helpers/test-db";

describe("Durable Email Queue, Retries, Opt-Out & Bounce Suppression", () => {
  it("retries failed deliveries with exponential backoff and enforces promotional opt-out", async () => {
    const tdb = await setupTestDb();
    try {
      const optedOutUser = await signUp({
        email: "no-promo@example.org",
        name: "No Promo",
        password: "Password!1234",
        promotionalOptIn: false,
      });
      const optedInUser = await signUp({
        email: "yes-promo@example.org",
        name: "Yes Promo",
        password: "Password!1234",
        promotionalOptIn: true,
      });

      // Promotional email to opted-out user must be suppressed
      const supRes = await enqueueEmail({
        templateKey: "event_reminder",
        to: optedOutUser.user.email,
        recipientUserId: optedOutUser.user.id,
        variables: { name: "No Promo", headline: "Reminder", message: "Hello" },
      });
      expect(supRes?.status).toBe("suppressed");

      // Promotional email to opted-in user is queued
      const okRes = await enqueueEmail({
        templateKey: "event_reminder",
        to: optedInUser.user.email,
        recipientUserId: optedInUser.user.id,
        variables: { name: "Yes Promo", headline: "Reminder", message: "Hello" },
      });
      expect(okRes?.status).toBe("queued");

      // Simulate transient provider failure -> retry scheduled
      const failingProvider: EmailProvider = {
        name: "sink",
        async send() {
          throw new Error("Simulated SMTP timeout");
        },
        verifyWebhookSignature: () => true,
      };
      setEmailProviderForTest(failingProvider);

      const firstRun = await processPendingEmailJobs(10);
      expect(firstRun.retried).toBeGreaterThanOrEqual(1);

      const [retriedJob] = await tdb.db
        .select()
        .from(schema.emailJobs)
        .where(eq(schema.emailJobs.id, okRes!.jobId));
      expect(retriedJob.status).toBe("queued");
      expect(retriedJob.attempts).toBe(1);
      expect(retriedJob.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());

      // Reset to working provider and move nextAttemptAt to now -> succeeds
      setEmailProviderForTest(null);
      await tdb.db
        .update(schema.emailJobs)
        .set({ nextAttemptAt: new Date(Date.now() - 1000) })
        .where(eq(schema.emailJobs.id, okRes!.jobId));

      const secondRun = await processPendingEmailJobs(10);
      expect(secondRun.sent).toBeGreaterThanOrEqual(1);

      // Bounce webhook suppresses subsequent emails
      const bouncePayload = JSON.stringify({
        type: "email.bounced",
        email: optedInUser.user.email,
        reason: "Mailbox unavailable",
      });
      const sig = createHmac("sha256", getServerEnv().EMAIL_WEBHOOK_SECRET)
        .update(bouncePayload)
        .digest("hex");
      await handleEmailWebhook(bouncePayload, sig);

      const afterBounce = await enqueueEmail({
        templateKey: "event_update",
        to: optedInUser.user.email,
        recipientUserId: optedInUser.user.id,
        variables: { name: "Yes Promo", headline: "Update", message: "Test" },
      });
      expect(afterBounce?.status).toBe("suppressed");
    } finally {
      setEmailProviderForTest(null);
      await tdb.close();
    }
  });
});
