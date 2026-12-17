import { asc } from "drizzle-orm";
import { requireOrganizer } from "@/server/auth/service";
import { getDb, schema } from "@/server/db";
import { DEFAULT_EMAIL_TEMPLATES } from "@/server/email/templates";
import { handleRouteError, jsonOk } from "@/server/security/http";

export async function GET() {
  try {
    await requireOrganizer();
    const db = getDb();
    const rows = await db.select().from(schema.emailTemplates).orderBy(asc(schema.emailTemplates.key));
    const templates = rows.length > 0 ? rows : DEFAULT_EMAIL_TEMPLATES;
    return jsonOk({ templates });
  } catch (err) {
    return handleRouteError(err);
  }
}
