import "server-only";
import { and, asc, eq, inArray, lte } from "drizzle-orm";
import { getDb, isDatabaseConfigured, schema } from "@/server/db";
import type { CampaignSegmentFilter } from "@/server/db/schema";
import { getServerEnv } from "@/server/env";
import { generateOpaqueToken, sha256Hex } from "@/server/security/crypto";
import { recordAuditLog } from "@/server/security/audit";
import { AppError } from "@/server/security/http";
import { getEmailProvider } from "./provider";
import { DEFAULT_EMAIL_TEMPLATES, renderTemplateString, type TemplateCategory } from "./templates";

const RETRY_DELAYS_MINUTES = [1, 5, 15, 60, 240];

export function computeNextAttemptDate(attempts: number, now = new Date()): Date {
  const delayMin = RETRY_DELAYS_MINUTES[Math.min(Math.max(0, attempts - 1), RETRY_DELAYS_MINUTES.length - 1)] ?? 240;
  return new Date(now.getTime() + delayMin * 60_000);
}

async function getTemplateOrDefault(key: string) {
  if (isDatabaseConfigured()) {
    const db = getDb();
    const [row] = await db
      .select()
      .from(schema.emailTemplates)
      .where(eq(schema.emailTemplates.key, key))
      .limit(1);
    if (row) return row;
  }
  const def = DEFAULT_EMAIL_TEMPLATES.find((t) => t.key === key);
  if (!def) {
    throw new AppError("TEMPLATE_NOT_FOUND", `Email template '${key}' was not found.`, 404);
  }
  return def;
}

async function getOrCreateUnsubscribeUrl(email: string, userId?: string | null): Promise<string> {
  const { APP_URL } = getServerEnv();
  if (!isDatabaseConfigured() || !userId) {
    return `${APP_URL}/unsubscribe?email=${encodeURIComponent(email)}`;
  }
  const db = getDb();
  const token = generateOpaqueToken(24);
  await db.insert(schema.authTokens).values({
    userId,
    type: "unsubscribe",
    tokenHash: sha256Hex(token),
    expiresAt: new Date(Date.now() + 90 * 24 * 3600_000),
  });
  return `${APP_URL}/unsubscribe?token=${encodeURIComponent(token)}`;
}

export async function enqueueEmail(params: {
  templateKey: string;
  to: string;
  recipientUserId?: string | null;
  variables?: Record<string, string>;
  campaignId?: string | null;
  categoryOverride?: TemplateCategory;
  subjectOverride?: string | null;
  bodyOverride?: string | null;
}): Promise<{ jobId: string; status: "queued" | "suppressed" } | null> {
  if (!isDatabaseConfigured()) return null;
  const normalizedEmail = params.to.trim().toLowerCase();
  const db = getDb();

  const tpl = await getTemplateOrDefault(params.templateKey);
  const category = params.categoryOverride ?? tpl.category;

  const [pref] = await db
    .select()
    .from(schema.emailPreferences)
    .where(eq(schema.emailPreferences.email, normalizedEmail))
    .limit(1);

  let suppressedReason: string | null = null;
  if (pref?.suppressedReason) {
    suppressedReason = pref.suppressedReason;
  } else if (category === "promotional" && (!pref || !pref.promotionalOptIn || pref.unsubscribedAt)) {
    suppressedReason = "No promotional opt-in";
  }

  const vars: Record<string, string> = { ...(params.variables ?? {}) };
  if (category === "promotional" && !vars.unsubscribeUrl) {
    vars.unsubscribeUrl = await getOrCreateUnsubscribeUrl(normalizedEmail, params.recipientUserId);
  }

  const subject = renderTemplateString(params.subjectOverride || tpl.subjectTemplate, vars, {
    escapeValues: false,
  });
  const htmlBody = params.bodyOverride
    ? renderTemplateString(tpl.htmlTemplate.replace("{{message}}", params.bodyOverride), vars, {
        escapeValues: true,
      })
    : renderTemplateString(tpl.htmlTemplate, vars, { escapeValues: true });
  const textBody = params.bodyOverride
    ? renderTemplateString(tpl.textTemplate.replace("{{message}}", params.bodyOverride), vars, {
        escapeValues: false,
      })
    : renderTemplateString(tpl.textTemplate, vars, { escapeValues: false });

  const status = suppressedReason ? "suppressed" : "queued";
  const [job] = await db
    .insert(schema.emailJobs)
    .values({
      templateKey: params.templateKey,
      campaignId: params.campaignId ?? null,
      category,
      recipientEmail: normalizedEmail,
      recipientUserId: params.recipientUserId ?? null,
      subject,
      htmlBody,
      textBody,
      status,
      lastError: suppressedReason,
      nextAttemptAt: new Date(),
    })
    .returning({ id: schema.emailJobs.id });

  return { jobId: job.id, status };
}

/**
 * Safely enqueues email without letting delivery or queue failures abort critical
 * registration/payment database workflows.
 */
export async function enqueueEmailSafe(params: Parameters<typeof enqueueEmail>[0]): Promise<void> {
  try {
    await enqueueEmail(params);
  } catch (err) {
    console.error("[email-enqueue-error]", err instanceof Error ? err.message : "unknown");
  }
}

export async function processPendingEmailJobs(limit = 25): Promise<{
  processed: number;
  sent: number;
  retried: number;
  failed: number;
}> {
  if (!isDatabaseConfigured()) return { processed: 0, sent: 0, retried: 0, failed: 0 };
  const db = getDb();
  const provider = getEmailProvider();
  const now = new Date();

  const dueJobs = await db
    .select()
    .from(schema.emailJobs)
    .where(and(eq(schema.emailJobs.status, "queued"), lte(schema.emailJobs.nextAttemptAt, now)))
    .orderBy(asc(schema.emailJobs.nextAttemptAt))
    .limit(limit);

  let sent = 0;
  let retried = 0;
  let failed = 0;

  for (const job of dueJobs) {
    const nextAttemptNumber = job.attempts + 1;
    try {
      const result = await provider.send({
        to: job.recipientEmail,
        subject: job.subject,
        html: job.htmlBody,
        text: job.textBody,
        headers: {
          "X-HackVita-Template": job.templateKey,
          "X-HackVita-Category": job.category,
        },
      });
      await db
        .update(schema.emailJobs)
        .set({
          status: "sent",
          attempts: nextAttemptNumber,
          provider: result.provider,
          providerMessageId: result.messageId,
          sentAt: new Date(),
          lastError: null,
          updatedAt: new Date(),
        })
        .where(eq(schema.emailJobs.id, job.id));
      sent += 1;
    } catch (err) {
      const sanitizedMessage = (err instanceof Error ? err.message : "Delivery error").slice(0, 240);
      const exhausted = nextAttemptNumber >= job.maxAttempts;
      await db
        .update(schema.emailJobs)
        .set({
          status: exhausted ? "failed" : "queued",
          attempts: nextAttemptNumber,
          nextAttemptAt: exhausted ? now : computeNextAttemptDate(nextAttemptNumber, now),
          lastError: sanitizedMessage,
          updatedAt: new Date(),
        })
        .where(eq(schema.emailJobs.id, job.id));
      if (exhausted) failed += 1;
      else retried += 1;
    }
  }

  return { processed: dueJobs.length, sent, retried, failed };
}

export async function handleEmailWebhook(rawBody: string, signatureHeader: string | null) {
  const provider = getEmailProvider();
  if (!provider.verifyWebhookSignature(rawBody, signatureHeader)) {
    throw new AppError("INVALID_WEBHOOK_SIGNATURE", "Invalid email webhook signature.", 401);
  }
  let payload: {
    type?: string;
    messageId?: string;
    email?: string;
    reason?: string;
  };
  try {
    payload = JSON.parse(rawBody) as typeof payload;
  } catch {
    throw new AppError("INVALID_JSON", "Invalid webhook payload.", 400);
  }

  const db = getDb();
  const eventType = payload.type || "";
  const messageId = payload.messageId || "";

  if (messageId) {
    if (eventType === "email.delivered" || eventType === "delivered") {
      await db
        .update(schema.emailJobs)
        .set({ status: "delivered", deliveredAt: new Date(), updatedAt: new Date() })
        .where(eq(schema.emailJobs.providerMessageId, messageId));
    } else if (eventType === "email.bounced" || eventType === "bounced") {
      await db
        .update(schema.emailJobs)
        .set({
          status: "bounced",
          lastError: payload.reason?.slice(0, 240) || "Bounced",
          updatedAt: new Date(),
        })
        .where(eq(schema.emailJobs.providerMessageId, messageId));
    } else if (eventType === "email.complained" || eventType === "complained") {
      await db
        .update(schema.emailJobs)
        .set({
          status: "complained",
          lastError: "Spam complaint received",
          updatedAt: new Date(),
        })
        .where(eq(schema.emailJobs.providerMessageId, messageId));
    }
  }

  if ((eventType.includes("bounce") || eventType.includes("complain")) && payload.email) {
    const email = payload.email.trim().toLowerCase();
    await db
      .insert(schema.emailPreferences)
      .values({
        email,
        promotionalOptIn: false,
        suppressedReason: eventType.includes("complain") ? "complaint" : "hard_bounce",
      })
      .onConflictDoUpdate({
        target: schema.emailPreferences.email,
        set: {
          promotionalOptIn: false,
          suppressedReason: eventType.includes("complain") ? "complaint" : "hard_bounce",
          updatedAt: new Date(),
        },
      });
  }

  return { received: true };
}

export async function renderTemplatePreview(params: {
  templateKey: string;
  subjectOverride?: string;
  htmlOverride?: string;
  textOverride?: string;
}) {
  const tpl = await getTemplateOrDefault(params.templateKey);
  const def = DEFAULT_EMAIL_TEMPLATES.find((d) => d.key === params.templateKey);
  const sample = def?.sampleData ?? { name: "Preview User" };
  return {
    key: tpl.key,
    name: tpl.name,
    category: tpl.category,
    subject: renderTemplateString(params.subjectOverride ?? tpl.subjectTemplate, sample, { escapeValues: false }),
    html: renderTemplateString(params.htmlOverride ?? tpl.htmlTemplate, sample, { escapeValues: true }),
    text: renderTemplateString(params.textOverride ?? tpl.textTemplate, sample, { escapeValues: false }),
  };
}

export async function resolveCampaignRecipients(
  filter: CampaignSegmentFilter,
  category: TemplateCategory,
): Promise<Array<{ userId: string; email: string; name: string }>> {
  const db = getDb();
  const regs = await db.select().from(schema.registrations);
  const allPayments = await db.select().from(schema.payments);
  const teamMembers = await db.select().from(schema.teamMembers);
  const regParticipants = await db.select().from(schema.registrationParticipants);

  const paymentStatusByReg = new Map<string, Set<string>>();
  for (const p of allPayments) {
    const set = paymentStatusByReg.get(p.registrationId) ?? new Set<string>();
    set.add(p.status);
    paymentStatusByReg.set(p.registrationId, set);
  }

  const teamMemberCount = new Map<string, number>();
  for (const m of teamMembers) {
    teamMemberCount.set(m.teamId, (teamMemberCount.get(m.teamId) ?? 0) + 1);
  }

  const filteredRegs = regs.filter((r) => {
    if (filter.registrationStatuses?.length && !filter.registrationStatuses.includes(r.status)) return false;
    if (filter.participationModes?.length && !filter.participationModes.includes(r.participationMode)) return false;
    const count = teamMemberCount.get(r.teamId) ?? 1;
    if (filter.soloOnly && count !== 1) return false;
    if (filter.teamOnly && count < 2) return false;
    if (filter.paymentStatuses?.length) {
      const pStatuses = paymentStatusByReg.get(r.id) ?? new Set<string>();
      const matchesPay = filter.paymentStatuses.some((ps) => {
        if (ps === "unpaid") return !pStatuses.has("captured");
        return pStatuses.has(ps);
      });
      if (!matchesPay) return false;
    }
    return true;
  });

  const userIdSet = new Set<string>();
  const hasRegFilters = Boolean(
    filter.registrationStatuses?.length ||
      filter.participationModes?.length ||
      filter.paymentStatuses?.length ||
      filter.soloOnly ||
      filter.teamOnly,
  );

  if (hasRegFilters) {
    const regIds = new Set(filteredRegs.map((r) => r.id));
    for (const rp of regParticipants) {
      if (regIds.has(rp.registrationId)) userIdSet.add(rp.userId);
    }
    for (const r of filteredRegs) userIdSet.add(r.createdByUserId);
  } else {
    const allUsers = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.isDeleted, false));
    for (const u of allUsers) userIdSet.add(u.id);
  }

  if (userIdSet.size === 0) return [];
  const targetUsers = await db
    .select({
      id: schema.users.id,
      email: schema.users.email,
      name: schema.users.name,
      isDeleted: schema.users.isDeleted,
    })
    .from(schema.users)
    .where(inArray(schema.users.id, Array.from(userIdSet)));

  const prefs = await db.select().from(schema.emailPreferences);
  const prefByEmail = new Map(prefs.map((p) => [p.email.toLowerCase(), p]));

  return targetUsers
    .filter((u) => !u.isDeleted)
    .filter((u) => {
      const pref = prefByEmail.get(u.email.toLowerCase());
      if (pref?.suppressedReason) return false;
      if (category === "promotional") {
        return Boolean(pref?.promotionalOptIn && !pref.unsubscribedAt);
      }
      return true;
    })
    .map((u) => ({ userId: u.id, email: u.email, name: u.name }));
}

export async function dispatchCampaign(campaignId: string, actorUserId: string) {
  const db = getDb();
  const [campaign] = await db
    .select()
    .from(schema.emailCampaigns)
    .where(eq(schema.emailCampaigns.id, campaignId))
    .limit(1);
  if (!campaign) {
    throw new AppError("CAMPAIGN_NOT_FOUND", "Campaign not found.", 404);
  }
  if (campaign.status !== "approved" && campaign.status !== "scheduled") {
    throw new AppError("CAMPAIGN_NOT_APPROVED", "Campaign must be approved before sending.", 400);
  }

  const recipients = await resolveCampaignRecipients(campaign.segmentFilterJson, campaign.category);
  for (const r of recipients) {
    await enqueueEmail({
      templateKey: campaign.templateKey,
      to: r.email,
      recipientUserId: r.userId,
      campaignId: campaign.id,
      categoryOverride: campaign.category,
      subjectOverride: campaign.subjectOverride,
      bodyOverride: campaign.bodyOverride,
      variables: {
        name: r.name,
        headline: campaign.title,
        message: campaign.bodyOverride || "",
      },
    });
  }

  await db
    .update(schema.emailCampaigns)
    .set({
      status: "completed",
      sentAt: new Date(),
      recipientCount: recipients.length,
      updatedAt: new Date(),
    })
    .where(eq(schema.emailCampaigns.id, campaign.id));

  await recordAuditLog({
    actorUserId,
    action: "email.campaign.dispatched",
    targetType: "email_campaign",
    targetId: campaign.id,
    metadata: { recipientCount: recipients.length, category: campaign.category },
  });

  return { recipientCount: recipients.length };
}
