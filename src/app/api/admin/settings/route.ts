import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireOrganizer } from "@/server/auth/service";
import { getDb, schema } from "@/server/db";
import { getEventSettingsRow } from "@/server/domain/public-config";
import { evaluateLivePaymentReadiness, evaluateRegistrationReadiness } from "@/server/domain/readiness";
import { getServerEnv } from "@/server/env";
import { recordAuditLog } from "@/server/security/audit";
import { assertSameOrigin } from "@/server/security/csrf";
import { AppError, getClientIp, handleRouteError, jsonOk, parseJsonBody } from "@/server/security/http";

const nullableDate = z
  .string()
  .datetime({ offset: true })
  .or(z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/))
  .nullable()
  .optional();

const settingsPatchSchema = z.object({
  statusLabel: z.string().trim().min(1).max(60).optional(),
  expectedTiming: z.string().trim().min(1).max(60).optional(),
  exactDatesDisplay: z.string().trim().max(120).nullable().optional(),
  eventStartAt: nullableDate,
  eventEndAt: nullableDate,
  registrationOpen: z.boolean().optional(),
  registrationOpenAt: nullableDate,
  registrationCloseAt: nullableDate,
  allowRegistrationEdits: z.boolean().optional(),
  editDeadlineAt: nullableDate,
  maxRegistrations: z.number().int().positive().nullable().optional(),
  waitlistEnabled: z.boolean().optional(),
  minTeamSize: z.number().int().min(1).max(10).optional(),
  maxTeamSize: z.number().int().min(1).max(10).optional(),
  soloAllowed: z.boolean().optional(),
  inPersonEnabled: z.boolean().optional(),
  remoteEnabled: z.boolean().optional(),
  venue: z.string().trim().max(240).nullable().optional(),
  reportingTime: z.string().trim().max(240).nullable().optional(),
  onCampusArrangements: z.string().trim().max(500).nullable().optional(),
  remotePlatform: z.string().trim().max(240).nullable().optional(),
  submissionProcess: z.string().trim().max(500).nullable().optional(),
  remoteJudging: z.string().trim().max(500).nullable().optional(),
  eligibility: z.string().trim().max(1000).nullable().optional(),
  rulesMarkdown: z.string().trim().max(10000).nullable().optional(),
  prizesMarkdown: z.string().trim().max(5000).nullable().optional(),
  rulebookUrl: z.string().trim().url().max(300).nullable().or(z.literal("")).optional(),
  feeRequired: z.boolean().optional(),
  feeAmountPaise: z.number().int().nonnegative().nullable().optional(),
  feeCurrency: z.enum(["INR"]).optional(),
  feeBasis: z.enum(["per_team", "per_participant"]).optional(),
  livePaymentsApproved: z.boolean().optional(),
  merchantAccountConfirmed: z.boolean().optional(),
  privacyPolicyMarkdown: z.string().trim().max(20000).nullable().optional(),
  termsMarkdown: z.string().trim().max(20000).nullable().optional(),
  refundPolicyMarkdown: z.string().trim().max(20000).nullable().optional(),
  siteUrl: z.string().trim().url().max(240).nullable().or(z.literal("")).optional(),
  contactsJson: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(80),
        role: z.string().trim().min(1).max(80),
        phoneDisplay: z.string().trim().max(40).nullable(),
        phoneE164: z.string().trim().max(30).nullable(),
      }),
    )
    .optional(),
  socialsJson: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(40),
        label: z.string().trim().min(1).max(60),
        href: z.string().trim().url().nullable().or(z.literal("")),
      }),
    )
    .optional(),
});

function toDateOrNull(val: string | null | undefined, fallback: Date | null): Date | null {
  if (val === undefined) return fallback;
  if (val === null || val === "") return null;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) {
    throw new AppError("INVALID_DATE", "Invalid date/time format.", 400);
  }
  return d;
}

export async function GET() {
  try {
    await requireOrganizer();
    const settings = await getEventSettingsRow();
    const env = getServerEnv();
    return jsonOk({
      settings,
      registrationReadiness: settings ? evaluateRegistrationReadiness(settings) : null,
      livePaymentReadiness: settings ? evaluateLivePaymentReadiness(settings, env) : null,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await requireOrganizer();
    const body = await parseJsonBody(request, settingsPatchSchema);
    const current = await getEventSettingsRow();
    if (!current) {
      throw new AppError("SETTINGS_NOT_INITIALIZED", "Run database seed first.", 503);
    }

    const minSize = body.minTeamSize ?? current.minTeamSize;
    const maxSize = body.maxTeamSize ?? current.maxTeamSize;
    if (minSize > maxSize) {
      throw new AppError("INVALID_TEAM_BOUNDS", "minTeamSize cannot exceed maxTeamSize.", 400);
    }

    const candidate = {
      ...current,
      statusLabel: body.statusLabel ?? current.statusLabel,
      expectedTiming: body.expectedTiming ?? current.expectedTiming,
      exactDatesDisplay: body.exactDatesDisplay !== undefined ? body.exactDatesDisplay || null : current.exactDatesDisplay,
      eventStartAt: toDateOrNull(body.eventStartAt, current.eventStartAt),
      eventEndAt: toDateOrNull(body.eventEndAt, current.eventEndAt),
      registrationOpen: body.registrationOpen ?? current.registrationOpen,
      registrationOpenAt: toDateOrNull(body.registrationOpenAt, current.registrationOpenAt),
      registrationCloseAt: toDateOrNull(body.registrationCloseAt, current.registrationCloseAt),
      allowRegistrationEdits: body.allowRegistrationEdits ?? current.allowRegistrationEdits,
      editDeadlineAt: toDateOrNull(body.editDeadlineAt, current.editDeadlineAt),
      maxRegistrations: body.maxRegistrations !== undefined ? body.maxRegistrations : current.maxRegistrations,
      waitlistEnabled: body.waitlistEnabled ?? current.waitlistEnabled,
      minTeamSize: minSize,
      maxTeamSize: maxSize,
      soloAllowed: body.soloAllowed ?? current.soloAllowed,
      inPersonEnabled: body.inPersonEnabled ?? current.inPersonEnabled,
      remoteEnabled: body.remoteEnabled ?? current.remoteEnabled,
      venue: body.venue !== undefined ? body.venue || null : current.venue,
      reportingTime: body.reportingTime !== undefined ? body.reportingTime || null : current.reportingTime,
      onCampusArrangements:
        body.onCampusArrangements !== undefined ? body.onCampusArrangements || null : current.onCampusArrangements,
      remotePlatform: body.remotePlatform !== undefined ? body.remotePlatform || null : current.remotePlatform,
      submissionProcess:
        body.submissionProcess !== undefined ? body.submissionProcess || null : current.submissionProcess,
      remoteJudging: body.remoteJudging !== undefined ? body.remoteJudging || null : current.remoteJudging,
      eligibility: body.eligibility !== undefined ? body.eligibility || null : current.eligibility,
      rulesMarkdown: body.rulesMarkdown !== undefined ? body.rulesMarkdown || null : current.rulesMarkdown,
      prizesMarkdown: body.prizesMarkdown !== undefined ? body.prizesMarkdown || null : current.prizesMarkdown,
      rulebookUrl: body.rulebookUrl !== undefined ? body.rulebookUrl || null : current.rulebookUrl,
      feeRequired: body.feeRequired ?? current.feeRequired,
      feeAmountPaise: body.feeAmountPaise !== undefined ? body.feeAmountPaise : current.feeAmountPaise,
      feeCurrency: body.feeCurrency ?? current.feeCurrency,
      feeBasis: body.feeBasis ?? current.feeBasis,
      livePaymentsApproved: body.livePaymentsApproved ?? current.livePaymentsApproved,
      merchantAccountConfirmed: body.merchantAccountConfirmed ?? current.merchantAccountConfirmed,
      privacyPolicyMarkdown:
        body.privacyPolicyMarkdown !== undefined ? body.privacyPolicyMarkdown || null : current.privacyPolicyMarkdown,
      termsMarkdown: body.termsMarkdown !== undefined ? body.termsMarkdown || null : current.termsMarkdown,
      refundPolicyMarkdown:
        body.refundPolicyMarkdown !== undefined ? body.refundPolicyMarkdown || null : current.refundPolicyMarkdown,
      siteUrl: body.siteUrl !== undefined ? body.siteUrl || null : current.siteUrl,
      contactsJson: body.contactsJson ?? current.contactsJson,
      socialsJson: body.socialsJson
        ? body.socialsJson.map((s) => ({ ...s, href: s.href || null }))
        : current.socialsJson,
    };

    if (candidate.registrationOpen) {
      const regGate = evaluateRegistrationReadiness(candidate);
      if (!regGate.ready) {
        throw new AppError(
          "REGISTRATION_NOT_READY",
          `Cannot open registration until required details are set: ${regGate.missing.join(", ")}.`,
          400,
          { missing: regGate.missing },
        );
      }
    }

    const env = getServerEnv();
    if (candidate.livePaymentsApproved) {
      const payGate = evaluateLivePaymentReadiness(candidate, env);
      if (!payGate.ready) {
        throw new AppError(
          "LIVE_PAYMENTS_NOT_READY",
          `Cannot approve live payments until requirements pass: ${payGate.missing.join(", ")}.`,
          400,
          { missing: payGate.missing },
        );
      }
    }

    const db = getDb();
    const [saved] = await db
      .update(schema.eventSettings)
      .set({
        ...candidate,
        updatedByUserId: session.user.id,
        updatedAt: new Date(),
      })
      .where(eq(schema.eventSettings.id, "hackvita-5-0"))
      .returning();

    await recordAuditLog({
      actorUserId: session.user.id,
      action: "admin.settings.updated",
      targetType: "event_settings",
      targetId: "hackvita-5-0",
      metadata: {
        registrationOpen: saved.registrationOpen,
        feeRequired: saved.feeRequired,
        feeAmountPaise: saved.feeAmountPaise,
        livePaymentsApproved: saved.livePaymentsApproved,
      },
      ipAddress: getClientIp(request),
    });

    return jsonOk({
      settings: saved,
      registrationReadiness: evaluateRegistrationReadiness(saved),
      livePaymentReadiness: evaluateLivePaymentReadiness(saved, env),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
