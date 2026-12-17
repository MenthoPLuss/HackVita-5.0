import "server-only";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type AppDatabase = NodePgDatabase<typeof schema>;

declare global {
  var __hackvitaPool: Pool | undefined;
  var __hackvitaTestDb: AppDatabase | null | undefined;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(globalThis.__hackvitaTestDb || process.env.DATABASE_URL);
}

export function setTestDb(db: AppDatabase | null) {
  globalThis.__hackvitaTestDb = db;
}

export function getDb(): AppDatabase {
  if (globalThis.__hackvitaTestDb) {
    return globalThis.__hackvitaTestDb;
  }

  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not configured.");
  }

  if (!globalThis.__hackvitaPool) {
    globalThis.__hackvitaPool = new Pool({
      connectionString: url,
      max: 10,
      idleTimeoutMillis: 30_000,
    });
  }

  return drizzle(globalThis.__hackvitaPool, { schema });
}

export async function closeDbPool() {
  if (globalThis.__hackvitaPool) {
    await globalThis.__hackvitaPool.end();
    globalThis.__hackvitaPool = undefined;
  }
}

export { schema };
