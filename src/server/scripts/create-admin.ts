import "./load-env";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { eq } from "drizzle-orm";
import { closeDbPool, getDb, schema } from "../db";
import { hashPassword } from "../security/crypto";
import { recordAuditLog } from "../security/audit";

function parseArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1];
  }
  return undefined;
}

async function main() {
  let email = parseArg("--email") || process.env.ADMIN_EMAIL;
  let name = parseArg("--name") || process.env.ADMIN_NAME;
  let roleArg = parseArg("--role") || process.env.ADMIN_ROLE || "organizer";
  let password = parseArg("--password") || process.env.ADMIN_PASSWORD;

  if (!email || !name || !password) {
    const rl = readline.createInterface({ input, output });
    try {
      if (!email) email = (await rl.question("Organizer email: ")).trim();
      if (!name) name = (await rl.question("Organizer full name: ")).trim();
      if (!roleArg) roleArg = (await rl.question("Role (organizer | super_admin) [organizer]: ")).trim() || "organizer";
      if (!password) password = await rl.question("Password (min 12 chars): ");
    } finally {
      rl.close();
    }
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error("Valid email address is required.");
  }
  if (!name || name.trim().length < 2) {
    throw new Error("Full name is required.");
  }
  if (roleArg !== "organizer" && roleArg !== "super_admin") {
    throw new Error("Role must be 'organizer' or 'super_admin'.");
  }
  if (!password || password.length < 12) {
    throw new Error("Password must be at least 12 characters long.");
  }

  const db = getDb();
  const passwordHash = await hashPassword(password);
  const [existing] = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.email, normalizedEmail))
    .limit(1);

  let userId: string;
  if (existing) {
    await db
      .update(schema.users)
      .set({
        name: name.trim(),
        passwordHash,
        role: roleArg,
        emailVerifiedAt: existing.emailVerifiedAt ?? new Date(),
        isDeleted: false,
        deletedAt: null,
        updatedAt: new Date(),
      })
      .where(eq(schema.users.id, existing.id));
    userId = existing.id;
    console.log(`Updated existing account ${normalizedEmail} with role '${roleArg}'.`);
  } else {
    const [created] = await db
      .insert(schema.users)
      .values({
        email: normalizedEmail,
        name: name.trim(),
        passwordHash,
        role: roleArg,
        emailVerifiedAt: new Date(),
      })
      .returning({ id: schema.users.id });
    userId = created.id;
    console.log(`Created new ${roleArg} account for ${normalizedEmail}.`);
  }

  await db
    .insert(schema.emailPreferences)
    .values({
      userId,
      email: normalizedEmail,
      promotionalOptIn: false,
    })
    .onConflictDoNothing({ target: schema.emailPreferences.email });

  await recordAuditLog({
    actorUserId: userId,
    action: "admin.provisioned",
    targetType: "user",
    targetId: userId,
    metadata: { email: normalizedEmail, role: roleArg },
  });

  await closeDbPool();
}

main().catch(async (err) => {
  console.error("Failed to create organizer account:", err instanceof Error ? err.message : err);
  await closeDbPool();
  process.exit(1);
});
