import "server-only";
import { setDefaultAutoSelectFamilyAttemptTimeout } from "node:net";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import type { Database } from "./progress";
import * as schema from "./schema";

/*
 * Driver choice: node-postgres (`pg`) over TCP to Neon's pooled endpoint.
 *
 * - The app runs on Vercel Node functions (Fluid compute), which reuse an
 *   instance across requests, so a small module-level Pool keeps a warm TCP
 *   connection instead of paying the handshake per query.
 * - Better Auth needs interactive transactions (user + account are created
 *   together). Neon's HTTP driver cannot do those; pg can.
 * - The pooled URL (host contains "-pooler") puts PgBouncer in front, so many
 *   short-lived function instances do not exhaust Postgres connections.
 * - The same Drizzle code runs on PGlite in tests (see progress.test.ts).
 *
 * The WebSocket Pool from @neondatabase/serverless would also work, but only
 * buys anything on runtimes without TCP (edge), which this app does not use.
 */

let pool: Pool | undefined;
let db: NodePgDatabase<typeof schema> | undefined;

/** The database, created on first use so importing this module never needs env vars. */
export function getDb(): Database {
  if (!db) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not set. Accounts are disabled on this deployment.");
    // Neon's host resolves to several addresses, and Node gives each one 250 ms to
    // connect before moving on. From a machine far from the database region no
    // address answers that fast and every connection fails with ETIMEDOUT.
    setDefaultAutoSelectFamilyAttemptTimeout(2_000);
    // A handful of connections per function instance is plenty behind PgBouncer.
    pool = new Pool({ connectionString, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
    db = drizzle({ client: pool, schema });
  }
  return db as unknown as Database;
}

/** The node-postgres flavour, for libraries that want the concrete type (Better Auth's adapter). */
export function getNodeDb(): NodePgDatabase<typeof schema> {
  getDb();
  return db!;
}
