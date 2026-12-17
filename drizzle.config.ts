import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgresql://hackvita:hackvita_local_dev_password@localhost:5432/hackvita",
  },
  strict: true,
  verbose: true,
});
