import "server-only";
import { and, count, desc, eq, inArray, ne } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import { getServerEnv } from "@/server/env";
import { enqueueEmailSafe } from "@/server/email/queue";
import { getEventSettingsRow } from "@/server/domain/public-config";
import { evaluateCheckoutState, evaluateRegistrationReadiness } from "@/server/domain/readiness";
import { AppError } from "@/server/security/http";

function generateRegistrationCode(): string {
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `HV5-${rand}`;
}

export async function getUserRegistrations(userId: string) {
  const db = getDb();
  const memberships = await db
    .select({ teamId: schema.teamMembers.teamId })
    .from(schema.teamMembers)
    .where(eq(schema.teamMembers.userId, userId));

  const teamIds = memberships.map((m) => m.teamId);
  if (teamIds.length === 0) return [];

  const regs = await db
    .select()
    .from(schema.registrations)
    .where(inArray(schema.registrations.teamId, teamIds))
    .orderBy(desc(schema.registrations.createdAt));

  const out = [];
  for (const reg of regs) {
    const [team] = await db.select().from(schema.teams).where(eq(schema.teams.id, reg.teamId)).limit(1);
    const members = await db
      .select({
        userId: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        role: schema.teamMembers.role,
      })
      .from(schema.teamMembers)
      .innerJoin(schema.users, eq(schema.teamMembers.userId, schema.users.id))
      .where(eq(schema.teamMembers.teamId, reg.teamId));
    const payments = await db
      .select()
      .from(schema.payments)
      .where(eq(schema.payments.registrationId, reg.id))
      .orderBy(desc(schema.payments.createdAt));
    out.push({ ...reg, team, members, payments });
  }
  return out;
}

export async function createDraftRegistration(params: {
  teamId: string;
  userId: string;
  participationMode: "in_person" | "remote";
  projectTrack?: string;
  ideaSummary?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
}) {
  const db = getDb();
  const [team] = await db.select().from(schema.teams).where(eq(schema.teams.id, params.teamId)).limit(1);
  if (!team) throw new AppError("TEAM_NOT_FOUND", "Team not found.", 404);
  if (team.leaderUserId !== params.userId) {
    throw new AppError("FORBIDDEN", "Only the team leader can create a registration.", 403);
  }

  const settings = await getEventSettingsRow();
  if (!settings) {
    throw new AppError("SETTINGS_UNAVAILABLE", "Event settings are not initialized.", 503);
  }
  if (params.participationMode === "in_person" && !settings.inPersonEnabled) {
    throw new AppError("MODE_DISABLED", "In-person participation is not currently enabled.", 400);
  }
  if (params.participationMode === "remote" && !settings.remoteEnabled) {
    throw new AppError("MODE_DISABLED", "Remote participation is not currently enabled.", 400);
  }

  const existingForTeam = await db
    .select()
    .from(schema.registrations)
    .where(and(eq(schema.registrations.teamId, team.id), ne(schema.registrations.status, "cancelled")))
    .limit(1);

  if (existingForTeam.length > 0) {
    throw new AppError("DUPLICATE_TEAM_REGISTRATION", "This team already has an active registration.", 409);
  }

  const [created] = await db
    .insert(schema.registrations)
    .values({
      registrationCode: generateRegistrationCode(),
      teamId: team.id,
      createdByUserId: params.userId,
      participationMode: params.participationMode,
      status: "draft",
      projectTrack: params.projectTrack?.trim() || null,
      ideaSummary: params.ideaSummary?.trim() || null,
      emergencyContactName: params.emergencyContactName?.trim() || null,
      emergencyContactPhone: params.emergencyContactPhone?.trim() || null,
      feeCurrency: settings.feeCurrency,
    })
    .returning();

  return created;
}

export async function updateRegistrationDetails(params: {
  registrationId: string;
  userId: string;
  participationMode?: "in_person" | "remote";
  projectTrack?: string | null;
  ideaSummary?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
}) {
  const db = getDb();
  const [reg] = await db
    .select()
    .from(schema.registrations)
    .where(eq(schema.registrations.id, params.registrationId))
    .limit(1);
  if (!reg) throw new AppError("REGISTRATION_NOT_FOUND", "Registration not found.", 404);

  const [team] = await db.select().from(schema.teams).where(eq(schema.teams.id, reg.teamId)).limit(1);
  if (!team || team.leaderUserId !== params.userId) {
    throw new AppError("FORBIDDEN", "Only the team leader can edit this registration.", 403);
  }
  if (reg.status === "cancelled") {
    throw new AppError("REGISTRATION_CANCELLED", "Cancelled registrations cannot be edited.", 400);
  }

  const settings = await getEventSettingsRow();
  if (reg.status !== "draft") {
    if (!settings?.allowRegistrationEdits) {
      throw new AppError("EDITS_LOCKED", "Organizers have disabled editing submitted registrations.", 403);
    }
    if (settings.editDeadlineAt && new Date() > settings.editDeadlineAt) {
      throw new AppError("EDIT_DEADLINE_PASSED", "The registration edit deadline has passed.", 403);
    }
  }

  const nextMode = params.participationMode ?? reg.participationMode;
  if (settings) {
    if (nextMode === "in_person" && !settings.inPersonEnabled) {
      throw new AppError("MODE_DISABLED", "In-person participation is disabled.", 400);
    }
    if (nextMode === "remote" && !settings.remoteEnabled) {
      throw new AppError("MODE_DISABLED", "Remote participation is disabled.", 400);
    }
  }

  const [updated] = await db
    .update(schema.registrations)
    .set({
      participationMode: nextMode,
      projectTrack: params.projectTrack !== undefined ? params.projectTrack : reg.projectTrack,
      ideaSummary: params.ideaSummary !== undefined ? params.ideaSummary : reg.ideaSummary,
      emergencyContactName:
        params.emergencyContactName !== undefined ? params.emergencyContactName : reg.emergencyContactName,
      emergencyContactPhone:
        params.emergencyContactPhone !== undefined ? params.emergencyContactPhone : reg.emergencyContactPhone,
      updatedAt: new Date(),
    })
    .where(eq(schema.registrations.id, reg.id))
    .returning();

  return updated;
}

export async function submitRegistration(params: {
  registrationId: string;
  userId: string;
  acceptTerms: boolean;
  acceptPrivacy: boolean;
}) {
  const db = getDb();
  if (!params.acceptTerms || !params.acceptPrivacy) {
    throw new AppError("POLICY_CONSENT_REQUIRED", "You must accept the Terms and Privacy Policy.", 400);
  }

  const settings = await getEventSettingsRow();
  if (!settings) {
    throw new AppError("SETTINGS_UNAVAILABLE", "Event settings are not initialized.", 503);
  }

  const readiness = evaluateRegistrationReadiness(settings);
  const checkoutState = evaluateCheckoutState(settings);
  if (!settings.registrationOpen || !readiness.ready || checkoutState.state === "registration_closed") {
    throw new AppError(
      "REGISTRATION_CLOSED",
      checkoutState.state === "registration_closed"
        ? checkoutState.reason
        : "Registration is not open until all required event details are confirmed.",
      400,
    );
  }
  if (checkoutState.state === "fee_unset_blocked") {
    throw new AppError("FEE_NOT_CONFIGURED", checkoutState.reason, 400);
  }

  const [reg] = await db
    .select()
    .from(schema.registrations)
    .where(eq(schema.registrations.id, params.registrationId))
    .limit(1);
  if (!reg) throw new AppError("REGISTRATION_NOT_FOUND", "Registration not found.", 404);

  const [team] = await db.select().from(schema.teams).where(eq(schema.teams.id, reg.teamId)).limit(1);
  if (!team || team.leaderUserId !== params.userId) {
    throw new AppError("FORBIDDEN", "Only the team leader can submit this registration.", 403);
  }
  if (reg.status !== "draft") {
    throw new AppError("ALREADY_SUBMITTED", `Registration is already in '${reg.status}' state.`, 409);
  }

  const members = await db
    .select({
      userId: schema.users.id,
      name: schema.users.name,
      email: schema.users.email,
      emailVerifiedAt: schema.users.emailVerifiedAt,
    })
    .from(schema.teamMembers)
    .innerJoin(schema.users, eq(schema.teamMembers.userId, schema.users.id))
    .where(eq(schema.teamMembers.teamId, team.id));

  if (members.length < settings.minTeamSize || members.length > settings.maxTeamSize) {
    throw new AppError(
      "INVALID_TEAM_SIZE",
      `Team size must be between ${settings.minTeamSize} and ${settings.maxTeamSize} members (currently ${members.length}).`,
      400,
    );
  }
  if (members.length === 1 && !settings.soloAllowed) {
    throw new AppError("SOLO_NOT_ALLOWED", "Solo participation is currently disabled.", 400);
  }
  const unverified = members.filter((m) => !m.emailVerifiedAt);
  if (unverified.length > 0) {
    throw new AppError(
      "MEMBERS_UNVERIFIED",
      `All team members must verify their email before submitting (${unverified.map((u) => u.email).join(", ")}).`,
      400,
    );
  }

  // Prevent duplicate active participation for any member across all registrations
  const memberIds = members.map((m) => m.userId);
  const existingActive = await db
    .select({ userId: schema.registrationParticipants.userId })
    .from(schema.registrationParticipants)
    .where(and(inArray(schema.registrationParticipants.userId, memberIds), eq(schema.registrationParticipants.isActive, true)));

  if (existingActive.length > 0) {
    throw new AppError(
      "DUPLICATE_PARTICIPANT_REGISTRATION",
      "One or more team members already belong to another active registration.",
      409,
    );
  }

  // Capacity check (counts submitted/awaiting_payment/confirmed)
  const [{ value: activeCount }] = await db
    .select({ value: count() })
    .from(schema.registrations)
    .where(inArray(schema.registrations.status, ["submitted", "awaiting_payment", "confirmed"]));

  const atCapacity = settings.maxRegistrations !== null && activeCount >= settings.maxRegistrations;
  if (atCapacity && !settings.waitlistEnabled) {
    throw new AppError("REGISTRATION_CAPACITY_FULL", "Event registration capacity has been reached.", 409);
  }

  const now = new Date();
  let nextStatus: "confirmed" | "awaiting_payment" | "waitlisted";
  let feeSnapshotPaise: number | null = null;

  if (atCapacity && settings.waitlistEnabled) {
    nextStatus = "waitlisted";
  } else if (checkoutState.state === "free") {
    nextStatus = "confirmed";
    feeSnapshotPaise = 0;
  } else {
    nextStatus = "awaiting_payment";
    feeSnapshotPaise =
      checkoutState.feeBasis === "per_participant"
        ? checkoutState.amountPerUnitPaise * members.length
        : checkoutState.amountPerUnitPaise;
  }

  // Record active participant locks + update registration inside transaction
  const updated = await db.transaction(async (tx) => {
    for (const m of members) {
      await tx.insert(schema.registrationParticipants).values({
        registrationId: reg.id,
        userId: m.userId,
        isActive: true,
      });
    }

    const [saved] = await tx
      .update(schema.registrations)
      .set({
        status: nextStatus,
        feeSnapshotPaise,
        feeCurrency: settings.feeCurrency,
        acceptedTermsAt: now,
        acceptedPrivacyAt: now,
        submittedAt: now,
        confirmedAt: nextStatus === "confirmed" ? now : null,
        updatedAt: now,
      })
      .where(eq(schema.registrations.id, reg.id))
      .returning();

    return saved;
  });

  const { APP_URL } = getServerEnv();
  const leader = members.find((m) => m.userId === params.userId) ?? members[0];
  if (nextStatus === "confirmed") {
    for (const m of members) {
      await enqueueEmailSafe({
        templateKey: "registration_confirmed",
        to: m.email,
        recipientUserId: m.userId,
        variables: {
          name: m.name,
          teamName: team.name,
          registrationCode: updated.registrationCode,
          mode: updated.participationMode,
          eventTiming: settings.exactDatesDisplay || settings.expectedTiming,
          dashboardUrl: `${APP_URL}/dashboard`,
        },
      });
    }
  } else if (leader) {
    await enqueueEmailSafe({
      templateKey: "registration_received",
      to: leader.email,
      recipientUserId: leader.userId,
      variables: {
        name: leader.name,
        teamName: team.name,
        registrationCode: updated.registrationCode,
        status: updated.status,
        mode: updated.participationMode,
        nextSteps:
          nextStatus === "awaiting_payment"
            ? "Complete payment in your dashboard to confirm your registration."
            : "You have been placed on the waitlist. We will notify you if a spot opens.",
      },
    });
  }

  return updated;
}

export async function cancelRegistration(params: {
  registrationId: string;
  actorUserId: string;
  reason?: string;
  isOrganizerOverride?: boolean;
}) {
  const db = getDb();
  const [reg] = await db
    .select()
    .from(schema.registrations)
    .where(eq(schema.registrations.id, params.registrationId))
    .limit(1);
  if (!reg) throw new AppError("REGISTRATION_NOT_FOUND", "Registration not found.", 404);

  const [team] = await db.select().from(schema.teams).where(eq(schema.teams.id, reg.teamId)).limit(1);
  if (!params.isOrganizerOverride && (!team || team.leaderUserId !== params.actorUserId)) {
    throw new AppError("FORBIDDEN", "Only the team leader or an organizer can cancel this registration.", 403);
  }
  if (reg.status === "cancelled") {
    return reg;
  }

  const now = new Date();
  const updated = await db.transaction(async (tx) => {
    await tx
      .update(schema.registrationParticipants)
      .set({ isActive: false })
      .where(eq(schema.registrationParticipants.registrationId, reg.id));

    const [saved] = await tx
      .update(schema.registrations)
      .set({
        status: "cancelled",
        cancelledAt: now,
        cancellationReason: params.reason?.trim() || "Cancelled by requester",
        updatedAt: now,
      })
      .where(eq(schema.registrations.id, reg.id))
      .returning();
    return saved;
  });

  const leader = team
    ? (await db.select().from(schema.users).where(eq(schema.users.id, team.leaderUserId)).limit(1))[0]
    : undefined;
  if (leader) {
    await enqueueEmailSafe({
      templateKey: "cancellation_refund",
      to: leader.email,
      recipientUserId: leader.id,
      variables: {
        name: leader.name,
        registrationCode: updated.registrationCode,
        status: "cancelled",
        details: updated.cancellationReason || "Registration cancelled.",
      },
    });
  }

  return updated;
}
