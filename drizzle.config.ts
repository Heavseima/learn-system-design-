import { setDefaultAutoSelectFamilyAttemptTimeout } from "node:net";
import { defineConfig } from "drizzle-kit";

// Node gives each resolved address 250 ms to connect. From far away from the
// database region that is too short and migrations fail with ETIMEDOUT.
setDefaultAutoSelectFamilyAttemptTimeout(2_000);

// drizzle-kit does not read .env files itself. Node 20.12+ can, so a local
// .env.local works for `pnpm db:migrate` without adding dotenv.
for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // The file is optional; the variable may come from the shell instead.
  }
}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  // Migrations use the direct (unpooled) URL when it is set: DDL through
  // PgBouncer in transaction mode works, but a direct connection is the safe
  // default for schema changes. Falls back to DATABASE_URL.
  dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL ?? "" },
  strict: true,
  verbose: true,
});
