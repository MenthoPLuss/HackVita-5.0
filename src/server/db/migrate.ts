import "../scripts/load-env";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import path from "node:path";
import { closeDbPool, getDb } from "./index";

async function main() {
  const db = getDb();
  const migrationsFolder = path.resolve(process.cwd(), "drizzle");
  console.log(`Applying migrations from ${migrationsFolder}...`);
  await migrate(db, { migrationsFolder });
  console.log("Database migrations applied successfully.");
  await closeDbPool();
}

main().catch(async (err) => {
  console.error("Migration failed:", err);
  await closeDbPool();
  process.exit(1);
});
