import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/db/progress";
import * as schema from "@/db/schema";

/*
 * End to end on in-process Postgres: the real Better Auth config from
 * src/lib/auth.ts on the generated migration, through its HTTP handler (where
 * rate limiting lives), then the real sync Server Action authorising from the
 * session cookie. Only the Next request scope and the pg pool are stubbed.
 */

const ctx = vi.hoisted(() => ({ db: null as unknown, cookie: "" }));

vi.mock("server-only", () => ({}));
vi.mock("@/db/client", () => ({ getDb: () => ctx.db, getNodeDb: () => ctx.db }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(ctx.cookie ? { cookie: ctx.cookie } : {}) }));

const ORIGIN = "http://localhost:3000";
let client: PGlite;

beforeAll(async () => {
  process.env.DATABASE_URL = "postgres://pglite.test/db";
  process.env.BETTER_AUTH_SECRET = "test-secret-that-is-long-enough-for-better-auth-0123456789";
  process.env.BETTER_AUTH_URL = ORIGIN;
  client = new PGlite();
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: fileURLToPath(new URL("../../../drizzle", import.meta.url)) });
  ctx.db = db;
});

afterAll(async () => {
  await client.close();
});

let ip = 0;
async function call(path: string, body: unknown, from = `203.0.113.${++ip}`) {
  const { getAuth } = await import("@/lib/auth");
  return getAuth().handler(
    new Request(`${ORIGIN}/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": from },
      body: JSON.stringify(body),
    }),
  );
}

async function signUpAndIn(email: string, password = "correct horse battery") {
  const up = await call("/sign-up/email", { name: "Learner", email, password });
  expect(up.status).toBe(200);
  const res = await call("/sign-in/email", { email, password });
  expect(res.status).toBe(200);
  const setCookie = res.headers.getSetCookie().map((c) => c.split(";")[0]);
  expect(setCookie.join(";")).toMatch(/session_token=/);
  return setCookie.join("; ");
}

describe("accounts and sync", () => {
  it("refuses sync without a session", async () => {
    const { syncProgress } = await import("./actions");
    ctx.cookie = "";
    expect(await syncProgress({ lessons: {}, quizzes: {}, exercises: {} })).toEqual({ ok: false, reason: "signed-out" });
  });

  it("signs up, signs in with an httpOnly cookie, and syncs", async () => {
    const res = await call("/sign-up/email", { name: "Ada", email: "ada@example.com", password: "correct horse battery" });
    expect(res.status).toBe(200);
    const signIn = await call("/sign-in/email", { email: "ada@example.com", password: "correct horse battery" });
    const raw = signIn.headers.getSetCookie().find((c) => c.includes("session_token"));
    expect(raw).toMatch(/HttpOnly/i);
    expect(raw).toMatch(/SameSite=Lax/i);

    ctx.cookie = raw!.split(";")[0];
    const { syncProgress } = await import("./actions");
    const first = await syncProgress({ lessons: { "lesson:scaling/load-balancing": { status: "started", updatedAt: 10 } }, quizzes: {}, exercises: {} });
    expect(first).toEqual({ ok: true, state: { lessons: { "lesson:scaling/load-balancing": { status: "started", updatedAt: 10 } }, quizzes: {}, exercises: {} } });

    const stale = await syncProgress({ lessons: { "lesson:scaling/load-balancing": { status: "done", updatedAt: 5 } }, quizzes: {}, exercises: {} });
    expect(stale.ok && stale.state.lessons["lesson:scaling/load-balancing"].status).toBe("started");
  });

  it("rejects malformed input inside the action", async () => {
    ctx.cookie = await signUpAndIn("grace@example.com");
    const { syncProgress } = await import("./actions");
    expect(await syncProgress({ lessons: { "not an id": { status: "done", updatedAt: 1 } }, quizzes: {}, exercises: {} })).toEqual({ ok: false, reason: "invalid" });
    expect(await syncProgress("junk")).toEqual({ ok: false, reason: "invalid" });
  });

  it("keeps two accounts' progress apart", async () => {
    const { syncProgress } = await import("./actions");
    ctx.cookie = await signUpAndIn("one@example.com");
    await syncProgress({ lessons: { "case:news-feed": { status: "done", updatedAt: 1 } }, quizzes: {}, exercises: {} });
    ctx.cookie = await signUpAndIn("two@example.com");
    const other = await syncProgress({ lessons: {}, quizzes: {}, exercises: {} });
    expect(other).toEqual({ ok: true, state: { lessons: {}, quizzes: {}, exercises: {} } });
  });

  it("answers a duplicate sign-up like a fresh one, and a wrong password like an unknown email", async () => {
    await signUpAndIn("taken@example.com");
    const duplicate = await call("/sign-up/email", { name: "Someone", email: "taken@example.com", password: "another password 1" });
    const fresh = await call("/sign-up/email", { name: "Someone", email: "fresh@example.com", password: "another password 1" });
    expect(duplicate.status).toBe(fresh.status);
    expect(Object.keys(await duplicate.json()).sort()).toEqual(Object.keys(await fresh.json()).sort());

    const wrong = await call("/sign-in/email", { email: "taken@example.com", password: "not the password" });
    const unknown = await call("/sign-in/email", { email: "nobody@example.com", password: "not the password" });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(await wrong.json()).toEqual(await unknown.json());
  });

  it("enforces the minimum password length", async () => {
    const res = await call("/sign-up/email", { name: "Short", email: "short@example.com", password: "123456789" });
    expect(res.status).toBe(400);
  });

  it("rate limits repeated sign-in attempts from one address", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) statuses.push((await call("/sign-in/email", { email: "nobody@example.com", password: "whatever-it-is" }, "198.51.100.7")).status);
    expect(statuses).toContain(429);
  });

  it("deletes progress with the user", async () => {
    const { syncProgress } = await import("./actions");
    ctx.cookie = await signUpAndIn("leaving@example.com");
    await syncProgress({ lessons: { "case:news-feed": { status: "done", updatedAt: 1 } }, quizzes: {}, exercises: {} });
    const db = ctx.db as Database;
    const { eq } = await import("drizzle-orm");
    await db.delete(schema.user).where(eq(schema.user.email, "leaving@example.com"));
    expect(await db.select().from(schema.lessonProgress).where(eq(schema.lessonProgress.itemId, "case:news-feed"))).toHaveLength(1); // one@example.com's row only
    expect(await syncProgress({ lessons: {}, quizzes: {}, exercises: {} })).toEqual({ ok: false, reason: "signed-out" });
  });
});
