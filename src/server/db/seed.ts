import "../scripts/load-env";
import { closeDbPool, getDb, schema, type AppDatabase } from "./index";
import { contact as staticContact, editions as staticEditions } from "../../content/hackvita";
import { DEFAULT_EMAIL_TEMPLATES } from "../email/templates";

export async function seedDatabase(db: AppDatabase) {
  // 1. Seed singleton HackVita 5.0 event settings with confirmed facts only.
  // Unconfirmed fields remain null; registration & live payments remain disabled.
  await db
    .insert(schema.eventSettings)
    .values({
      id: "hackvita-5-0",
      eventName: "HackVita 5.0",
      statusLabel: "Coming Soon",
      expectedTiming: "Early 2027",
      exactDatesDisplay: null,
      eventStartAt: null,
      eventEndAt: null,
      registrationOpen: false,
      registrationOpenAt: null,
      registrationCloseAt: null,
      allowRegistrationEdits: true,
      editDeadlineAt: null,
      maxRegistrations: null,
      waitlistEnabled: false,
      minTeamSize: 1,
      maxTeamSize: 4,
      soloAllowed: true,
      inPersonEnabled: true,
      remoteEnabled: true,
      venue: null,
      reportingTime: null,
      onCampusArrangements: null,
      remotePlatform: null,
      submissionProcess: null,
      remoteJudging: null,
      eligibility: null,
      rulesMarkdown: null,
      prizesMarkdown: null,
      rulebookUrl: null,
      feeRequired: false,
      feeAmountPaise: null,
      feeCurrency: "INR",
      feeBasis: "per_team",
      livePaymentsApproved: false,
      merchantAccountConfirmed: false,
      privacyPolicyMarkdown: null,
      termsMarkdown: null,
      refundPolicyMarkdown: null,
      siteUrl: null,
      contactsJson: staticContact.people.map((p) => ({
        name: p.name,
        role: p.role,
        phoneDisplay: p.phoneDisplay,
        phoneE164: p.phoneE164,
      })),
      socialsJson: staticContact.socials.map((s) => ({
        id: s.id,
        label: s.label,
        href: s.href,
      })),
    })
    .onConflictDoNothing({ target: schema.eventSettings.id });

  // 2. Seed historical editions (1.0 - 4.0) with empty winner records awaiting data.
  for (let i = 0; i < staticEditions.length; i++) {
    const ed = staticEditions[i];
    await db
      .insert(schema.editions)
      .values({
        id: ed.id,
        version: ed.version,
        year: ed.year,
        status: ed.status,
        description: ed.description,
        detailNote: ed.detailNote,
        sortOrder: i + 1,
      })
      .onConflictDoNothing({ target: schema.editions.id });
  }

  // 3. Seed default editable email templates.
  for (const tpl of DEFAULT_EMAIL_TEMPLATES) {
    await db
      .insert(schema.emailTemplates)
      .values({
        key: tpl.key,
        name: tpl.name,
        category: tpl.category,
        subjectTemplate: tpl.subjectTemplate,
        htmlTemplate: tpl.htmlTemplate,
        textTemplate: tpl.textTemplate,
      })
      .onConflictDoNothing({ target: schema.emailTemplates.key });
  }
}

async function main() {
  const db = getDb();
  await seedDatabase(db);
  console.log("Database seed completed (no default admin password created).");
  await closeDbPool();
}

const isMainModule =
  typeof process !== "undefined" &&
  process.argv[1] &&
  process.argv[1].replace(/\\/g, "/").endsWith("src/server/db/seed.ts");

if (isMainModule) {
  main().catch(async (err) => {
    console.error("Seed failed:", err);
    await closeDbPool();
    process.exit(1);
  });
}
