import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { setTestDb, schema, type AppDatabase } from "@/server/db";
import { seedDatabase } from "@/server/db/seed";
import { resetEnvCacheForTest } from "@/server/env";
import { resetRateLimitsForTest } from "@/server/security/rate-limit";
import { eq } from "drizzle-orm";

export interface TestDbHandle {
  pglite: PGlite;
  db: AppDatabase;
  close: () => Promise<void>;
}

export async function setupTestDb(): Promise<TestDbHandle> {
  resetEnvCacheForTest();
  resetRateLimitsForTest();

  const pglite = new PGlite();
  const migrationDir = path.resolve(process.cwd(), "drizzle");
  const sqlFiles = fs
    .readdirSync(migrationDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of sqlFiles) {
    const raw = fs.readFileSync(path.join(migrationDir, file), "utf8");
    const statements = raw
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const stmt of statements) {
      await pglite.exec(stmt);
    }
  }

  const db = drizzle(pglite, { schema }) as unknown as AppDatabase;
  setTestDb(db);
  await seedDatabase(db);

  return {
    pglite,
    db,
    close: async () => {
      setTestDb(null);
      await pglite.close();
    },
  };
}

export async function confirmEventSettingsForRegistration(
  db: AppDatabase,
  overrides?: Partial<typeof schema.eventSettings.$inferInsert>,
) {
  await db
    .update(schema.eventSettings)
    .set({
      exactDatesDisplay: "14–15 February 2027",
      eventStartAt: new Date("2027-02-14T09:00:00Z"),
      eventEndAt: new Date("2027-02-15T09:00:00Z"),
      registrationOpen: true,
      registrationCloseAt: new Date("2027-02-10T18:29:59Z"),
      venue: "Main Auditorium, Jorhat Engineering College",
      reportingTime: "08:30 IST",
      onCampusArrangements: "Workspace tables, power, and Wi-Fi confirmed",
      remotePlatform: "Discord + Devfolio",
      eligibility: "Open to college students and builders",
      privacyPolicyMarkdown: "Organizer-approved Privacy Policy text.",
      termsMarkdown: "Organizer-approved Terms text.",
      refundPolicyMarkdown: "Organizer-approved Refund Policy text.",
      ...overrides,
    })
    .where(eq(schema.eventSettings.id, "hackvita-5-0"));
}
