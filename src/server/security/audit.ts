import "server-only";
import { getDb, isDatabaseConfigured, schema } from "@/server/db";

const REDACTED_KEYS = new Set([
  "password",
  "passwordHash",
  "secret",
  "token",
  "apiKey",
  "razorpayKeySecret",
  "webhookSecret",
  "mfaSecret",
]);

function sanitizeMetadata(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (REDACTED_KEYS.has(k)) {
      out[k] = "[REDACTED]";
    } else if (v && typeof v === "object" && !Array.isArray(v)) {
      out[k] = sanitizeMetadata(v as Record<string, unknown>);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export async function recordAuditLog(params: {
  actorUserId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}): Promise<void> {
  if (!isDatabaseConfigured()) return;
  try {
    const db = getDb();
    await db.insert(schema.adminAuditLogs).values({
      actorUserId: params.actorUserId ?? null,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId ?? null,
      metadataJson: sanitizeMetadata(params.metadata ?? {}),
      ipAddress: params.ipAddress ?? null,
    });
  } catch (err) {
    console.error("[audit-log-error]", err instanceof Error ? err.message : "unknown");
  }
}
