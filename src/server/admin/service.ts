import "server-only";
import { and, count, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import { getServerEnv } from "@/server/env";
import { getEventSettingsRow } from "@/server/domain/public-config";
import { evaluateLivePaymentReadiness, evaluateRegistrationReadiness } from "@/server/domain/readiness";
import { recordAuditLog } from "@/server/security/audit";
import { AppError } from "@/server/security/http";

export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? "" : String(value);
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

export async function getAdminOverview() {
  const db = getDb();
  const settings = await getEventSettingsRow();
  const env = getServerEnv();

  const [{ value: userCount }] = await db
    .select({ value: count() })
    .from(schema.users)
    .where(eq(schema.users.isDeleted, false));
  const [{ value: teamCount }] = await db.select({ value: count() }).from(schema.teams);
  const regs = await db.select().from(schema.registrations);
  const pays = await db.select().from(schema.payments);
  const jobs = await db.select().from(schema.emailJobs);

  const registrationReadiness = settings
    ? evaluateRegistrationReadiness(settings)
    : { ready: false, missing: ["Database seed not initialized"] };
  const livePaymentReadiness = settings
    ? evaluateLivePaymentReadiness(settings, env)
    : { ready: false, missing: ["Database seed not initialized"] };

  return {
    counts: {
      users: userCount,
      teams: teamCount,
      registrationsTotal: regs.length,
      registrationsConfirmed: regs.filter((r) => r.status === "confirmed").length,
      registrationsAwaitingPayment: regs.filter((r) => r.status === "awaiting_payment").length,
      registrationsWaitlisted: regs.filter((r) => r.status === "waitlisted").length,
      paymentsCapturedCount: pays.filter((p) => p.status === "captured").length,
      paymentsCapturedPaise: pays
        .filter((p) => p.status === "captured")
        .reduce((sum, p) => sum + p.amountPaise, 0),
      emailQueued: jobs.filter((j) => j.status === "queued").length,
      emailFailed: jobs.filter((j) => j.status === "failed").length,
    },
    paymentEnv: {
      provider: env.PAYMENT_PROVIDER,
      mode: env.PAYMENT_MODE,
      liveModeEnabled: env.PAYMENT_LIVE_MODE_ENABLED,
    },
    emailEnv: {
      provider: env.EMAIL_PROVIDER,
      fromAddress: env.EMAIL_FROM_ADDRESS,
    },
    registrationReadiness,
    livePaymentReadiness,
    settings,
  };
}

export async function listAdminRegistrations(filters?: {
  status?: string;
  mode?: string;
  query?: string;
}) {
  const db = getDb();
  const regs = await db.select().from(schema.registrations).orderBy(desc(schema.registrations.createdAt));
  const allTeams = await db.select().from(schema.teams);
  const teamMap = new Map(allTeams.map((t) => [t.id, t]));
  const allMembers = await db
    .select({
      teamId: schema.teamMembers.teamId,
      userId: schema.users.id,
      name: schema.users.name,
      email: schema.users.email,
      role: schema.teamMembers.role,
    })
    .from(schema.teamMembers)
    .innerJoin(schema.users, eq(schema.teamMembers.userId, schema.users.id));
  const allPayments = await db.select().from(schema.payments).orderBy(desc(schema.payments.createdAt));

  const membersByTeam = new Map<string, typeof allMembers>();
  for (const m of allMembers) {
    const arr = membersByTeam.get(m.teamId) ?? [];
    arr.push(m);
    membersByTeam.set(m.teamId, arr);
  }

  const paymentsByReg = new Map<string, typeof allPayments>();
  for (const p of allPayments) {
    const arr = paymentsByReg.get(p.registrationId) ?? [];
    arr.push(p);
    paymentsByReg.set(p.registrationId, arr);
  }

  const q = filters?.query?.trim().toLowerCase() || "";
  return regs
    .map((r) => {
      const team = teamMap.get(r.teamId);
      const members = membersByTeam.get(r.teamId) ?? [];
      const payments = paymentsByReg.get(r.id) ?? [];
      return {
        ...r,
        teamName: team?.name ?? "Unknown",
        isSolo: team?.isSolo ?? members.length <= 1,
        members,
        latestPayment: payments[0] ?? null,
        payments,
      };
    })
    .filter((item) => {
      if (filters?.status && filters.status !== "all" && item.status !== filters.status) return false;
      if (filters?.mode && filters.mode !== "all" && item.participationMode !== filters.mode) return false;
      if (q) {
        const hay = [
          item.registrationCode,
          item.teamName,
          ...item.members.map((m) => `${m.name} ${m.email}`),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
}

export async function generateRegistrationsCsv(params: {
  actorUserId: string;
  status?: string;
  mode?: string;
  ipAddress?: string;
}): Promise<string> {
  const rows = await listAdminRegistrations({ status: params.status, mode: params.mode });

  const header = [
    "Registration Code",
    "Team Name",
    "Solo",
    "Member Count",
    "Leader Email",
    "Member Emails",
    "Mode",
    "Status",
    "Fee (INR)",
    "Latest Payment Status",
    "Submitted At",
    "Confirmed At",
  ];

  const lines = [header.map(escapeCsvCell).join(",")];
  for (const r of rows) {
    const leader = r.members.find((m) => m.role === "leader") ?? r.members[0];
    lines.push(
      [
        r.registrationCode,
        r.teamName,
        r.isSolo ? "Yes" : "No",
        r.members.length,
        leader?.email ?? "",
        r.members.map((m) => m.email).join("; "),
        r.participationMode,
        r.status,
        r.feeSnapshotPaise !== null ? (r.feeSnapshotPaise / 100).toFixed(2) : "0.00",
        r.latestPayment?.status ?? "none",
        r.submittedAt?.toISOString() ?? "",
        r.confirmedAt?.toISOString() ?? "",
      ]
        .map(escapeCsvCell)
        .join(","),
    );
  }

  await recordAuditLog({
    actorUserId: params.actorUserId,
    action: "admin.registrations.csv_exported",
    targetType: "registration_export",
    metadata: {
      rowCount: rows.length,
      statusFilter: params.status ?? "all",
      modeFilter: params.mode ?? "all",
    },
    ipAddress: params.ipAddress,
  });

  return lines.join("\r\n");
}

export async function updateAdminRegistrationStatus(params: {
  registrationId: string;
  nextStatus: "submitted" | "awaiting_payment" | "confirmed" | "waitlisted" | "cancelled";
  reason: string;
  actorUserId: string;
  ipAddress?: string;
}) {
  const db = getDb();
  const [reg] = await db
    .select()
    .from(schema.registrations)
    .where(eq(schema.registrations.id, params.registrationId))
    .limit(1);
  if (!reg) throw new AppError("REGISTRATION_NOT_FOUND", "Registration not found.", 404);

  // Safeguard: cannot confirm a paid registration without a captured payment unless explicitly overriding free/manual
  if (params.nextStatus === "confirmed" && (reg.feeSnapshotPaise ?? 0) > 0) {
    const [captured] = await db
      .select()
      .from(schema.payments)
      .where(and(eq(schema.payments.registrationId, reg.id), eq(schema.payments.status, "captured")))
      .limit(1);
    if (!captured) {
      throw new AppError(
        "PAYMENT_VERIFICATION_REQUIRED",
        "Cannot mark a fee-bearing registration as confirmed without a captured payment record.",
        409,
      );
    }
  }

  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .update(schema.registrations)
      .set({
        status: params.nextStatus,
        confirmedAt: params.nextStatus === "confirmed" ? now : reg.confirmedAt,
        cancelledAt: params.nextStatus === "cancelled" ? now : reg.cancelledAt,
        cancellationReason: params.nextStatus === "cancelled" ? params.reason : reg.cancellationReason,
        updatedAt: now,
      })
      .where(eq(schema.registrations.id, reg.id));

    await tx
      .update(schema.registrationParticipants)
      .set({ isActive: params.nextStatus !== "cancelled" })
      .where(eq(schema.registrationParticipants.registrationId, reg.id));
  });

  await recordAuditLog({
    actorUserId: params.actorUserId,
    action: "admin.registration.status_updated",
    targetType: "registration",
    targetId: reg.id,
    metadata: {
      previousStatus: reg.status,
      nextStatus: params.nextStatus,
      reason: params.reason,
    },
    ipAddress: params.ipAddress,
  });

  return { id: reg.id, status: params.nextStatus };
}
