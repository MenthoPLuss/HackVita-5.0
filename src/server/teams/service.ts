import "server-only";
import { and, desc, eq, gt } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import { getServerEnv } from "@/server/env";
import { enqueueEmailSafe } from "@/server/email/queue";
import { getEventSettingsRow } from "@/server/domain/public-config";
import { generateOpaqueToken, sha256Hex } from "@/server/security/crypto";
import { AppError } from "@/server/security/http";

function slugifyTeamName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base || "team"}-${suffix}`;
}

export async function getUserTeams(userId: string) {
  const db = getDb();
  const memberships = await db
    .select({
      teamId: schema.teams.id,
      name: schema.teams.name,
      slug: schema.teams.slug,
      isSolo: schema.teams.isSolo,
      leaderUserId: schema.teams.leaderUserId,
      myRole: schema.teamMembers.role,
      createdAt: schema.teams.createdAt,
    })
    .from(schema.teamMembers)
    .innerJoin(schema.teams, eq(schema.teamMembers.teamId, schema.teams.id))
    .where(eq(schema.teamMembers.userId, userId))
    .orderBy(desc(schema.teams.createdAt));

  const detailed = [];
  for (const m of memberships) {
    const members = await db
      .select({
        userId: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        emailVerifiedAt: schema.users.emailVerifiedAt,
        role: schema.teamMembers.role,
        joinedAt: schema.teamMembers.joinedAt,
      })
      .from(schema.teamMembers)
      .innerJoin(schema.users, eq(schema.teamMembers.userId, schema.users.id))
      .where(eq(schema.teamMembers.teamId, m.teamId));

    const invitations = await db
      .select({
        id: schema.teamInvitations.id,
        invitedEmail: schema.teamInvitations.invitedEmail,
        status: schema.teamInvitations.status,
        expiresAt: schema.teamInvitations.expiresAt,
        createdAt: schema.teamInvitations.createdAt,
      })
      .from(schema.teamInvitations)
      .where(eq(schema.teamInvitations.teamId, m.teamId))
      .orderBy(desc(schema.teamInvitations.createdAt));

    detailed.push({ ...m, members, invitations });
  }
  return detailed;
}

export async function getPendingInvitationsForEmail(emailInput: string) {
  const db = getDb();
  const email = emailInput.trim().toLowerCase();
  return db
    .select({
      id: schema.teamInvitations.id,
      teamId: schema.teamInvitations.teamId,
      teamName: schema.teams.name,
      invitedEmail: schema.teamInvitations.invitedEmail,
      status: schema.teamInvitations.status,
      expiresAt: schema.teamInvitations.expiresAt,
      inviterName: schema.users.name,
    })
    .from(schema.teamInvitations)
    .innerJoin(schema.teams, eq(schema.teamInvitations.teamId, schema.teams.id))
    .innerJoin(schema.users, eq(schema.teamInvitations.invitedByUserId, schema.users.id))
    .where(
      and(
        eq(schema.teamInvitations.invitedEmail, email),
        eq(schema.teamInvitations.status, "pending"),
        gt(schema.teamInvitations.expiresAt, new Date()),
      ),
    );
}

export async function createTeam(params: { userId: string; name: string; isSolo: boolean }) {
  const db = getDb();
  const settings = await getEventSettingsRow();
  if (params.isSolo && settings && !settings.soloAllowed) {
    throw new AppError("SOLO_DISABLED", "Solo participation is not permitted for this edition.", 400);
  }

  const trimmed = params.name.trim();
  if (trimmed.length < 2 || trimmed.length > 64) {
    throw new AppError("INVALID_TEAM_NAME", "Team name must be between 2 and 64 characters.", 400);
  }

  const [team] = await db
    .insert(schema.teams)
    .values({
      name: trimmed,
      slug: slugifyTeamName(trimmed),
      isSolo: params.isSolo,
      leaderUserId: params.userId,
    })
    .returning();

  await db.insert(schema.teamMembers).values({
    teamId: team.id,
    userId: params.userId,
    role: "leader",
  });

  return team;
}

export async function updateTeam(params: { teamId: string; actorUserId: string; name?: string; isSolo?: boolean }) {
  const db = getDb();
  const [team] = await db.select().from(schema.teams).where(eq(schema.teams.id, params.teamId)).limit(1);
  if (!team) throw new AppError("TEAM_NOT_FOUND", "Team not found.", 404);
  if (team.leaderUserId !== params.actorUserId) {
    throw new AppError("FORBIDDEN", "Only the team leader can update team settings.", 403);
  }

  const members = await db
    .select({ id: schema.teamMembers.id })
    .from(schema.teamMembers)
    .where(eq(schema.teamMembers.teamId, team.id));

  if (params.isSolo === true && members.length > 1) {
    throw new AppError("TEAM_HAS_MEMBERS", "Remove other members before switching to solo mode.", 400);
  }
  const settings = await getEventSettingsRow();
  if (params.isSolo === true && settings && !settings.soloAllowed) {
    throw new AppError("SOLO_DISABLED", "Solo participation is not permitted.", 400);
  }

  const [updated] = await db
    .update(schema.teams)
    .set({
      name: params.name ? params.name.trim() : team.name,
      isSolo: params.isSolo ?? team.isSolo,
      updatedAt: new Date(),
    })
    .where(eq(schema.teams.id, team.id))
    .returning();

  return updated;
}

export async function inviteTeamMember(params: {
  teamId: string;
  actorUserId: string;
  invitedEmail: string;
}): Promise<{ invitationId: string; tokenForTest?: string }> {
  const db = getDb();
  const [team] = await db.select().from(schema.teams).where(eq(schema.teams.id, params.teamId)).limit(1);
  if (!team) throw new AppError("TEAM_NOT_FOUND", "Team not found.", 404);
  if (team.leaderUserId !== params.actorUserId) {
    throw new AppError("FORBIDDEN", "Only the team leader can send invitations.", 403);
  }
  if (team.isSolo) {
    throw new AppError("SOLO_TEAM_NO_INVITES", "Switch team out of solo mode before inviting members.", 400);
  }

  const settings = await getEventSettingsRow();
  const maxSize = settings?.maxTeamSize ?? 4;

  const currentMembers = await db
    .select({ userId: schema.teamMembers.userId })
    .from(schema.teamMembers)
    .where(eq(schema.teamMembers.teamId, team.id));

  const pendingInvites = await db
    .select({ id: schema.teamInvitations.id, invitedEmail: schema.teamInvitations.invitedEmail })
    .from(schema.teamInvitations)
    .where(
      and(
        eq(schema.teamInvitations.teamId, team.id),
        eq(schema.teamInvitations.status, "pending"),
        gt(schema.teamInvitations.expiresAt, new Date()),
      ),
    );

  if (currentMembers.length + pendingInvites.length >= maxSize) {
    throw new AppError(
      "TEAM_CAPACITY_REACHED",
      `Team size cannot exceed ${maxSize} members (including pending invitations).`,
      400,
    );
  }

  const email = params.invitedEmail.trim().toLowerCase();
  if (pendingInvites.some((i) => i.invitedEmail === email)) {
    throw new AppError("INVITE_ALREADY_PENDING", "An invitation is already pending for this email.", 409);
  }

  const [inviter] = await db.select().from(schema.users).where(eq(schema.users.id, params.actorUserId)).limit(1);
  if (inviter?.email === email) {
    throw new AppError("CANNOT_INVITE_SELF", "You are already on this team.", 400);
  }

  const rawToken = generateOpaqueToken(24);
  const expiresAt = new Date(Date.now() + 7 * 24 * 3600_000);
  const [created] = await db
    .insert(schema.teamInvitations)
    .values({
      teamId: team.id,
      invitedEmail: email,
      invitedByUserId: params.actorUserId,
      tokenHash: sha256Hex(rawToken),
      status: "pending",
      expiresAt,
    })
    .returning({ id: schema.teamInvitations.id });

  const { APP_URL } = getServerEnv();
  await enqueueEmailSafe({
    templateKey: "team_invite",
    to: email,
    variables: {
      teamName: team.name,
      inviterName: inviter?.name || "Team Leader",
      inviteUrl: `${APP_URL}/teams/invite/${encodeURIComponent(rawToken)}`,
      expiresAt: expiresAt.toISOString(),
    },
  });

  return {
    invitationId: created.id,
    ...(process.env.NODE_ENV === "test" ? { tokenForTest: rawToken } : {}),
  };
}

export async function respondToInvitation(params: {
  tokenOrId: string;
  responderUserId: string;
  decision: "accept" | "decline";
}) {
  const db = getDb();
  const [responder] = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.id, params.responderUserId))
    .limit(1);
  if (!responder || responder.isDeleted) {
    throw new AppError("UNAUTHORIZED", "Account not found.", 401);
  }
  if (!responder.emailVerifiedAt) {
    throw new AppError("EMAIL_NOT_VERIFIED", "Verify your email before responding to team invitations.", 403);
  }

  const hash = sha256Hex(params.tokenOrId);
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.tokenOrId);

  const [inv] = await db
    .select()
    .from(schema.teamInvitations)
    .where(isUuid ? eq(schema.teamInvitations.id, params.tokenOrId) : eq(schema.teamInvitations.tokenHash, hash))
    .limit(1);

  if (!inv) {
    throw new AppError("INVITATION_NOT_FOUND", "Invitation not found.", 404);
  }
  if (inv.invitedEmail !== responder.email.toLowerCase()) {
    throw new AppError("FORBIDDEN", "This invitation belongs to a different email address.", 403);
  }
  if (inv.status !== "pending") {
    throw new AppError("INVITATION_ALREADY_RESOLVED", `Invitation has already been ${inv.status}.`, 409);
  }
  if (inv.expiresAt <= new Date()) {
    await db
      .update(schema.teamInvitations)
      .set({ status: "expired" })
      .where(eq(schema.teamInvitations.id, inv.id));
    throw new AppError("INVITATION_EXPIRED", "This invitation has expired.", 400);
  }

  const [team] = await db.select().from(schema.teams).where(eq(schema.teams.id, inv.teamId)).limit(1);
  if (!team) throw new AppError("TEAM_NOT_FOUND", "Team not found.", 404);

  if (params.decision === "accept") {
    const settings = await getEventSettingsRow();
    const maxSize = settings?.maxTeamSize ?? 4;
    const members = await db
      .select({ userId: schema.teamMembers.userId })
      .from(schema.teamMembers)
      .where(eq(schema.teamMembers.teamId, team.id));

    if (members.length >= maxSize) {
      throw new AppError("TEAM_CAPACITY_REACHED", `Team already has the maximum ${maxSize} members.`, 400);
    }
    if (!members.some((m) => m.userId === responder.id)) {
      // Prevent joining if team already has a confirmed registration and edits are locked
      const [activeReg] = await db
        .select()
        .from(schema.registrations)
        .where(and(eq(schema.registrations.teamId, team.id)))
        .limit(1);
      if (activeReg && activeReg.status !== "draft" && activeReg.status !== "cancelled") {
        throw new AppError(
          "TEAM_REGISTRATION_LOCKED",
          "Cannot join a team that already has a submitted or confirmed registration.",
          409,
        );
      }

      await db.insert(schema.teamMembers).values({
        teamId: team.id,
        userId: responder.id,
        role: "member",
      });
    }
  }

  await db
    .update(schema.teamInvitations)
    .set({
      status: params.decision === "accept" ? "accepted" : "declined",
      respondedAt: new Date(),
    })
    .where(eq(schema.teamInvitations.id, inv.id));

  const [leader] = await db.select().from(schema.users).where(eq(schema.users.id, team.leaderUserId)).limit(1);
  if (leader) {
    await enqueueEmailSafe({
      templateKey: "team_invite_response",
      to: leader.email,
      recipientUserId: leader.id,
      variables: {
        leaderName: leader.name,
        responderEmail: responder.email,
        decision: params.decision === "accept" ? "accepted" : "declined",
        teamName: team.name,
      },
    });
  }

  return { status: params.decision === "accept" ? "accepted" : "declined", teamId: team.id };
}

export async function revokeInvitation(invitationId: string, actorUserId: string) {
  const db = getDb();
  const [inv] = await db
    .select()
    .from(schema.teamInvitations)
    .where(eq(schema.teamInvitations.id, invitationId))
    .limit(1);
  if (!inv) throw new AppError("INVITATION_NOT_FOUND", "Invitation not found.", 404);
  const [team] = await db.select().from(schema.teams).where(eq(schema.teams.id, inv.teamId)).limit(1);
  if (!team || team.leaderUserId !== actorUserId) {
    throw new AppError("FORBIDDEN", "Only the team leader can revoke invitations.", 403);
  }
  await db
    .update(schema.teamInvitations)
    .set({ status: "revoked", respondedAt: new Date() })
    .where(eq(schema.teamInvitations.id, inv.id));
  return { revoked: true };
}

export async function removeTeamMember(teamId: string, targetUserId: string, actorUserId: string) {
  const db = getDb();
  const [team] = await db.select().from(schema.teams).where(eq(schema.teams.id, teamId)).limit(1);
  if (!team) throw new AppError("TEAM_NOT_FOUND", "Team not found.", 404);

  const isSelfLeave = targetUserId === actorUserId;
  if (!isSelfLeave && team.leaderUserId !== actorUserId) {
    throw new AppError("FORBIDDEN", "Only the team leader can remove members.", 403);
  }
  if (targetUserId === team.leaderUserId) {
    throw new AppError("LEADER_CANNOT_LEAVE", "Team leader cannot leave while leading the team.", 400);
  }

  const regs = await db
    .select()
    .from(schema.registrations)
    .where(eq(schema.registrations.teamId, team.id));
  if (regs.some((r) => r.status !== "draft" && r.status !== "cancelled")) {
    throw new AppError("TEAM_REGISTRATION_LOCKED", "Roster is locked after registration submission.", 409);
  }

  await db
    .delete(schema.teamMembers)
    .where(and(eq(schema.teamMembers.teamId, team.id), eq(schema.teamMembers.userId, targetUserId)));

  return { removed: true };
}
