import { defineConfig } from "drizzle-kit";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required for Drizzle database operations");
}

export default defineConfig({
  // Legacy developer-only Drizzle declaration. Production initialization and
  // runtime persistence are authoritative in scripts/server/schema-cthr-v2.1.sql
  // and scripts/server/pg-store.mjs; production workflows must not use this file.
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: databaseUrl,
  },
});
