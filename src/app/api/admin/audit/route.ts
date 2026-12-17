import { desc, eq } from "drizzle-orm";
import { requireOrganizer } from "@/server/auth/service";
import { getDb, schema } from "@/server/db";
import { handleRouteError, jsonOk } from "@/server/security/http";

export async function GET() {
  try {
    await requireOrganizer();
    const db = getDb();
    const logs = await db
      .select({
        id: schema.adminAuditLogs.id,
        action: schema.adminAuditLogs.action,
        targetType: schema.adminAuditLogs.targetType,
        targetId: schema.adminAuditLogs.targetId,
        metadataJson: schema.adminAuditLogs.metadataJson,
        ipAddress: schema.adminAuditLogs.ipAddress,
        createdAt: schema.adminAuditLogs.createdAt,
        actorEmail: schema.users.email,
      })
      .from(schema.adminAuditLogs)
      .leftJoin(schema.users, eq(schema.adminAuditLogs.actorUserId, schema.users.id))
      .orderBy(desc(schema.adminAuditLogs.createdAt))
      .limit(200);

    return jsonOk({ logs });
  } catch (err) {
    return handleRouteError(err);
  }
}
