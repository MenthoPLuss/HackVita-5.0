import { desc } from "drizzle-orm";
import { requireOrganizer } from "@/server/auth/service";
import { getDb, schema } from "@/server/db";
import { handleRouteError, jsonOk } from "@/server/security/http";

export async function GET() {
  try {
    await requireOrganizer();
    const db = getDb();
    const jobs = await db
      .select({
        id: schema.emailJobs.id,
        templateKey: schema.emailJobs.templateKey,
        category: schema.emailJobs.category,
        recipientEmail: schema.emailJobs.recipientEmail,
        subject: schema.emailJobs.subject,
        status: schema.emailJobs.status,
        attempts: schema.emailJobs.attempts,
        maxAttempts: schema.emailJobs.maxAttempts,
        provider: schema.emailJobs.provider,
        lastError: schema.emailJobs.lastError,
        nextAttemptAt: schema.emailJobs.nextAttemptAt,
        sentAt: schema.emailJobs.sentAt,
        createdAt: schema.emailJobs.createdAt,
      })
      .from(schema.emailJobs)
      .orderBy(desc(schema.emailJobs.createdAt))
      .limit(150);

    return jsonOk({ jobs });
  } catch (err) {
    return handleRouteError(err);
  }
}
