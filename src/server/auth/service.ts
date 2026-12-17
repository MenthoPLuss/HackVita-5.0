import "server-only";
import { and, eq, gt, isNull } from "drizzle-orm";
import { getDb, isDatabaseConfigured, schema } from "@/server/db";
import { getServerEnv } from "@/server/env";
import { enqueueEmailSafe } from "@/server/email/queue";
import { recordAuditLog } from "@/server/security/audit";
import {
  decryptSecret,
  encryptSecret,
  generateOpaqueToken,
  hashPassword,
  sha256Hex,
  verifyPassword,
} from "@/server/security/crypto";
import { AppError } from "@/server/security/http";
import { buildOtpAuthUri, generateRecoveryCodes, generateTotpSecret, verifyTotpCode } from "@/server/security/totp";
import { clearSessionCookie, getSessionCookieToken, SESSION_TTL_MS, setSessionCookie } from "./cookies";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: "participant" | "organizer" | "super_admin";
  emailVerifiedAt: Date | null;
  mfaEnabled: boolean;
}

export interface SessionContext {
  sessionId: string;
  mfaVerifiedAt: Date | null;
  user: AuthenticatedUser;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function signUp(params: {
  email: string;
  name: string;
  password: string;
  promotionalOptIn?: boolean;
  ipAddress?: string;
  userAgent?: string;
}): Promise<{ user: AuthenticatedUser; verificationTokenForTest?: string }> {
  const db = getDb();
  const email = normalizeEmail(params.email);
  const [existing] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.email, email))
    .limit(1);

  if (existing) {
    throw new AppError("EMAIL_ALREADY_REGISTERED", "An account with this email already exists.", 409);
  }

  const passwordHash = await hashPassword(params.password);
  const [created] = await db
    .insert(schema.users)
    .values({
      email,
      name: params.name.trim(),
      passwordHash,
      role: "participant", // Never allow public role escalation
    })
    .returning();

  await db.insert(schema.participantProfiles).values({ userId: created.id });
  await db.insert(schema.emailPreferences).values({
    userId: created.id,
    email,
    promotionalOptIn: Boolean(params.promotionalOptIn),
  });

  const rawToken = generateOpaqueToken(32);
  await db.insert(schema.authTokens).values({
    userId: created.id,
    type: "email_verify",
    tokenHash: sha256Hex(rawToken),
    expiresAt: new Date(Date.now() + 24 * 3600_000),
  });

  const { APP_URL } = getServerEnv();
  await enqueueEmailSafe({
    templateKey: "email_verification",
    to: email,
    recipientUserId: created.id,
    variables: {
      name: created.name,
      verifyUrl: `${APP_URL}/verify-email?token=${encodeURIComponent(rawToken)}`,
      expiresHours: "24",
    },
  });

  await createSessionForUser(created.id, {
    ipAddress: params.ipAddress,
    userAgent: params.userAgent,
  });

  return {
    user: {
      id: created.id,
      email: created.email,
      name: created.name,
      role: created.role,
      emailVerifiedAt: created.emailVerifiedAt,
      mfaEnabled: created.mfaEnabled,
    },
    ...(process.env.NODE_ENV === "test" ? { verificationTokenForTest: rawToken } : {}),
  };
}

export async function createSessionForUser(
  userId: string,
  meta?: { ipAddress?: string; userAgent?: string; mfaVerifiedAt?: Date | null },
  options?: { setCookie?: boolean },
): Promise<{ rawToken: string; expiresAt: Date; sessionId: string }> {
  const db = getDb();
  const rawToken = generateOpaqueToken(32);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  const [session] = await db
    .insert(schema.sessions)
    .values({
      userId,
      tokenHash: sha256Hex(rawToken),
      expiresAt,
      mfaVerifiedAt: meta?.mfaVerifiedAt ?? null,
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent?.slice(0, 240) ?? null,
    })
    .returning({ id: schema.sessions.id });

  if (options?.setCookie !== false) {
    try {
      await setSessionCookie(rawToken, expiresAt);
    } catch {
      /* Outside Next.js request context (e.g. unit tests) */
    }
  }

  return { rawToken, expiresAt, sessionId: session.id };
}

export async function signIn(params: {
  email: string;
  password: string;
  ipAddress?: string;
  userAgent?: string;
}): Promise<{
  user: AuthenticatedUser;
  mfaRequired: boolean;
  sessionToken: string;
}> {
  const db = getDb();
  const email = normalizeEmail(params.email);
  const [user] = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.email, email))
    .limit(1);

  if (!user || user.isDeleted) {
    throw new AppError("INVALID_CREDENTIALS", "Invalid email or password.", 401);
  }
  const ok = await verifyPassword(params.password, user.passwordHash);
  if (!ok) {
    throw new AppError("INVALID_CREDENTIALS", "Invalid email or password.", 401);
  }

  const session = await createSessionForUser(user.id, {
    ipAddress: params.ipAddress,
    userAgent: params.userAgent,
    mfaVerifiedAt: null,
  });

  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      emailVerifiedAt: user.emailVerifiedAt,
      mfaEnabled: user.mfaEnabled,
    },
    mfaRequired: user.mfaEnabled,
    sessionToken: session.rawToken,
  };
}

export async function signOut(rawToken?: string | null) {
  const token = rawToken ?? (await getSessionCookieToken().catch(() => null));
  if (token && isDatabaseConfigured()) {
    const db = getDb();
    await db.delete(schema.sessions).where(eq(schema.sessions.tokenHash, sha256Hex(token)));
  }
  try {
    await clearSessionCookie();
  } catch {
    /* Outside Next.js request context */
  }
}

export async function getSessionFromToken(rawToken: string | null | undefined): Promise<SessionContext | null> {
  if (!rawToken || !isDatabaseConfigured()) return null;
  const db = getDb();
  const tokenHash = sha256Hex(rawToken);
  const now = new Date();

  const rows = await db
    .select({
      sessionId: schema.sessions.id,
      mfaVerifiedAt: schema.sessions.mfaVerifiedAt,
      expiresAt: schema.sessions.expiresAt,
      userId: schema.users.id,
      email: schema.users.email,
      name: schema.users.name,
      role: schema.users.role,
      emailVerifiedAt: schema.users.emailVerifiedAt,
      mfaEnabled: schema.users.mfaEnabled,
      isDeleted: schema.users.isDeleted,
    })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.sessions.userId, schema.users.id))
    .where(and(eq(schema.sessions.tokenHash, tokenHash), gt(schema.sessions.expiresAt, now)))
    .limit(1);

  const row = rows[0];
  if (!row || row.isDeleted) return null;

  return {
    sessionId: row.sessionId,
    mfaVerifiedAt: row.mfaVerifiedAt,
    user: {
      id: row.userId,
      email: row.email,
      name: row.name,
      role: row.role,
      emailVerifiedAt: row.emailVerifiedAt,
      mfaEnabled: row.mfaEnabled,
    },
  };
}

export async function getCurrentSession(): Promise<SessionContext | null> {
  try {
    const token = await getSessionCookieToken();
    return await getSessionFromToken(token);
  } catch {
    return null;
  }
}

export async function requireAuth(rawTokenOverride?: string | null): Promise<SessionContext> {
  const session = rawTokenOverride !== undefined
    ? await getSessionFromToken(rawTokenOverride)
    : await getCurrentSession();
  if (!session) {
    throw new AppError("UNAUTHORIZED", "Authentication required.", 401);
  }
  return session;
}

export async function requireVerifiedParticipant(rawTokenOverride?: string | null): Promise<SessionContext> {
  const session = await requireAuth(rawTokenOverride);
  if (!session.user.emailVerifiedAt) {
    throw new AppError(
      "EMAIL_NOT_VERIFIED",
      "Please verify your email address before continuing.",
      403,
    );
  }
  return session;
}

export async function requireOrganizer(
  rawTokenOverride?: string | null,
  options?: { allowUnverifiedMfaSetup?: boolean },
): Promise<SessionContext> {
  const session = await requireAuth(rawTokenOverride);
  if (session.user.role !== "organizer" && session.user.role !== "super_admin") {
    throw new AppError("FORBIDDEN", "Organizer permissions are required.", 403);
  }
  if (!options?.allowUnverifiedMfaSetup) {
    const { REQUIRE_ADMIN_MFA } = getServerEnv();
    if (session.user.mfaEnabled && !session.mfaVerifiedAt) {
      throw new AppError("MFA_REQUIRED", "Multi-factor authentication verification is required.", 403);
    }
    if (REQUIRE_ADMIN_MFA && !session.user.mfaEnabled) {
      throw new AppError(
        "MFA_ENROLLMENT_REQUIRED",
        "Organizer MFA enrollment is required by server security policy.",
        403,
      );
    }
  }
  return session;
}

export async function verifyEmailToken(rawToken: string): Promise<{ verified: boolean }> {
  const db = getDb();
  const hash = sha256Hex(rawToken);
  const now = new Date();
  const [tok] = await db
    .select()
    .from(schema.authTokens)
    .where(
      and(
        eq(schema.authTokens.tokenHash, hash),
        eq(schema.authTokens.type, "email_verify"),
        isNull(schema.authTokens.usedAt),
        gt(schema.authTokens.expiresAt, now),
      ),
    )
    .limit(1);

  if (!tok) {
    throw new AppError("INVALID_OR_EXPIRED_TOKEN", "Verification link is invalid or has expired.", 400);
  }

  await db
    .update(schema.authTokens)
    .set({ usedAt: now })
    .where(eq(schema.authTokens.id, tok.id));

  await db
    .update(schema.users)
    .set({ emailVerifiedAt: now, updatedAt: now })
    .where(eq(schema.users.id, tok.userId));

  return { verified: true };
}

export async function resendVerificationEmail(userId: string) {
  const db = getDb();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!user || user.isDeleted) {
    throw new AppError("NOT_FOUND", "Account not found.", 404);
  }
  if (user.emailVerifiedAt) {
    return { alreadyVerified: true };
  }
  const rawToken = generateOpaqueToken(32);
  await db.insert(schema.authTokens).values({
    userId: user.id,
    type: "email_verify",
    tokenHash: sha256Hex(rawToken),
    expiresAt: new Date(Date.now() + 24 * 3600_000),
  });
  const { APP_URL } = getServerEnv();
  await enqueueEmailSafe({
    templateKey: "email_verification",
    to: user.email,
    recipientUserId: user.id,
    variables: {
      name: user.name,
      verifyUrl: `${APP_URL}/verify-email?token=${encodeURIComponent(rawToken)}`,
      expiresHours: "24",
    },
  });
  return { alreadyVerified: false };
}

export async function requestPasswordReset(emailInput: string): Promise<{ resetTokenForTest?: string }> {
  const db = getDb();
  const email = normalizeEmail(emailInput);
  const [user] = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1);

  // Anti-enumeration: always succeed cleanly even if user doesn't exist
  if (!user || user.isDeleted) {
    return {};
  }

  const rawToken = generateOpaqueToken(32);
  await db.insert(schema.authTokens).values({
    userId: user.id,
    type: "password_reset",
    tokenHash: sha256Hex(rawToken),
    expiresAt: new Date(Date.now() + 60 * 60_000),
  });

  const { APP_URL } = getServerEnv();
  await enqueueEmailSafe({
    templateKey: "password_reset",
    to: user.email,
    recipientUserId: user.id,
    variables: {
      name: user.name,
      resetUrl: `${APP_URL}/reset-password?token=${encodeURIComponent(rawToken)}`,
      expiresMinutes: "60",
    },
  });

  return process.env.NODE_ENV === "test" ? { resetTokenForTest: rawToken } : {};
}

export async function resetPassword(rawToken: string, newPassword: string): Promise<{ reset: boolean }> {
  const db = getDb();
  const hash = sha256Hex(rawToken);
  const now = new Date();
  const [tok] = await db
    .select()
    .from(schema.authTokens)
    .where(
      and(
        eq(schema.authTokens.tokenHash, hash),
        eq(schema.authTokens.type, "password_reset"),
        isNull(schema.authTokens.usedAt),
        gt(schema.authTokens.expiresAt, now),
      ),
    )
    .limit(1);

  if (!tok) {
    throw new AppError("INVALID_OR_EXPIRED_TOKEN", "Password reset link is invalid or has expired.", 400);
  }

  const passwordHash = await hashPassword(newPassword);
  await db
    .update(schema.authTokens)
    .set({ usedAt: now })
    .where(eq(schema.authTokens.id, tok.id));

  await db
    .update(schema.users)
    .set({ passwordHash, updatedAt: now })
    .where(eq(schema.users.id, tok.userId));

  // Revoke all active sessions on password reset
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, tok.userId));
  return { reset: true };
}

export async function setupMfa(userId: string): Promise<{ secret: string; otpAuthUri: string }> {
  const db = getDb();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!user || user.isDeleted) throw new AppError("NOT_FOUND", "User not found.", 404);
  const secret = generateTotpSecret();
  const encrypted = encryptSecret(secret);
  await db
    .update(schema.users)
    .set({ mfaSecretEnc: encrypted, mfaEnabled: false, updatedAt: new Date() })
    .where(eq(schema.users.id, user.id));
  return {
    secret,
    otpAuthUri: buildOtpAuthUri({ email: user.email, secret }),
  };
}

export async function confirmMfa(userId: string, sessionId: string, code: string): Promise<{ recoveryCodes: string[] }> {
  const db = getDb();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!user || !user.mfaSecretEnc) {
    throw new AppError("MFA_NOT_INITIALIZED", "Start MFA setup before confirming.", 400);
  }
  const secret = decryptSecret(user.mfaSecretEnc);
  if (!verifyTotpCode(secret, code)) {
    throw new AppError("INVALID_MFA_CODE", "Invalid authenticator code.", 400);
  }
  const recoveryCodes = generateRecoveryCodes(8);
  const hashes = recoveryCodes.map((c) => sha256Hex(c));
  const now = new Date();
  await db
    .update(schema.users)
    .set({
      mfaEnabled: true,
      mfaRecoveryHashesJson: hashes,
      updatedAt: now,
    })
    .where(eq(schema.users.id, user.id));
  await db
    .update(schema.sessions)
    .set({ mfaVerifiedAt: now })
    .where(eq(schema.sessions.id, sessionId));
  await recordAuditLog({
    actorUserId: user.id,
    action: "auth.mfa.enabled",
    targetType: "user",
    targetId: user.id,
  });
  return { recoveryCodes };
}

export async function verifySessionMfa(userId: string, sessionId: string, codeOrRecovery: string): Promise<{ verified: boolean }> {
  const db = getDb();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!user || !user.mfaEnabled || !user.mfaSecretEnc) {
    throw new AppError("MFA_NOT_ENABLED", "MFA is not enabled on this account.", 400);
  }
  const secret = decryptSecret(user.mfaSecretEnc);
  let valid = verifyTotpCode(secret, codeOrRecovery);
  let usedRecoveryIndex = -1;

  if (!valid) {
    const candidateHash = sha256Hex(codeOrRecovery.trim().toUpperCase());
    usedRecoveryIndex = user.mfaRecoveryHashesJson.findIndex((h) => h === candidateHash);
    if (usedRecoveryIndex !== -1) valid = true;
  }

  if (!valid) {
    throw new AppError("INVALID_MFA_CODE", "Invalid authentication code.", 401);
  }

  const now = new Date();
  if (usedRecoveryIndex !== -1) {
    const nextHashes = user.mfaRecoveryHashesJson.filter((_, idx) => idx !== usedRecoveryIndex);
    await db
      .update(schema.users)
      .set({ mfaRecoveryHashesJson: nextHashes, updatedAt: now })
      .where(eq(schema.users.id, user.id));
  }

  await db
    .update(schema.sessions)
    .set({ mfaVerifiedAt: now })
    .where(eq(schema.sessions.id, sessionId));

  return { verified: true };
}

export async function disableMfa(userId: string, password: string): Promise<{ disabled: boolean }> {
  const db = getDb();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!user) throw new AppError("NOT_FOUND", "User not found.", 404);
  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) throw new AppError("INVALID_CREDENTIALS", "Password confirmation failed.", 401);
  await db
    .update(schema.users)
    .set({
      mfaEnabled: false,
      mfaSecretEnc: null,
      mfaRecoveryHashesJson: [],
      updatedAt: new Date(),
    })
    .where(eq(schema.users.id, user.id));
  await recordAuditLog({
    actorUserId: user.id,
    action: "auth.mfa.disabled",
    targetType: "user",
    targetId: user.id,
  });
  return { disabled: true };
}

export async function exportUserData(userId: string) {
  const db = getDb();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!user) throw new AppError("NOT_FOUND", "User not found.", 404);

  const [profile] = await db
    .select()
    .from(schema.participantProfiles)
    .where(eq(schema.participantProfiles.userId, userId))
    .limit(1);

  const memberships = await db
    .select()
    .from(schema.teamMembers)
    .where(eq(schema.teamMembers.userId, userId));

  const regParticipations = await db
    .select()
    .from(schema.registrationParticipants)
    .where(eq(schema.registrationParticipants.userId, userId));

  const [emailPref] = await db
    .select()
    .from(schema.emailPreferences)
    .where(eq(schema.emailPreferences.email, user.email))
    .limit(1);

  return {
    exportedAt: new Date().toISOString(),
    account: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      emailVerifiedAt: user.emailVerifiedAt,
      mfaEnabled: user.mfaEnabled,
      createdAt: user.createdAt,
    },
    profile: profile ?? null,
    teamMemberships: memberships,
    registrations: regParticipations,
    emailPreference: emailPref
      ? {
          promotionalOptIn: emailPref.promotionalOptIn,
          unsubscribedAt: emailPref.unsubscribedAt,
        }
      : null,
  };
}

export async function deleteUserAccount(userId: string, password: string) {
  const db = getDb();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!user || user.isDeleted) throw new AppError("NOT_FOUND", "Account not found.", 404);
  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) throw new AppError("INVALID_CREDENTIALS", "Incorrect password.", 401);

  const activeRegs = await db
    .select({ registrationId: schema.registrationParticipants.registrationId, status: schema.registrations.status })
    .from(schema.registrationParticipants)
    .innerJoin(schema.registrations, eq(schema.registrationParticipants.registrationId, schema.registrations.id))
    .where(and(eq(schema.registrationParticipants.userId, userId), eq(schema.registrationParticipants.isActive, true)));

  if (activeRegs.some((r) => r.status === "confirmed" || r.status === "awaiting_payment")) {
    throw new AppError(
      "ACTIVE_REGISTRATION_EXISTS",
      "Cancel your active or awaiting-payment registration before deleting your account.",
      409,
    );
  }

  const now = new Date();
  const anonymizedEmail = `deleted+${user.id}@anonymized.invalid`;
  await db
    .update(schema.users)
    .set({
      email: anonymizedEmail,
      name: "Deleted Account",
      passwordHash: "deleted",
      mfaEnabled: false,
      mfaSecretEnc: null,
      mfaRecoveryHashesJson: [],
      isDeleted: true,
      deletedAt: now,
      updatedAt: now,
    })
    .where(eq(schema.users.id, userId));

  await db.delete(schema.participantProfiles).where(eq(schema.participantProfiles.userId, userId));
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, userId));
  await db
    .update(schema.emailPreferences)
    .set({ email: anonymizedEmail, promotionalOptIn: false, suppressedReason: "account_deleted", updatedAt: now })
    .where(eq(schema.emailPreferences.userId, userId));

  try {
    await clearSessionCookie();
  } catch {
    /* ignore */
  }
  return { deleted: true };
}
