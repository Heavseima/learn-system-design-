import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { EMPTY_PROGRESS, type ProgressState } from "@/lib/progress/types";
import { readProgress, upsertProgress, type Database } from "./progress";
import * as schema from "./schema";

const state = (partial: Partial<ProgressState>): ProgressState => ({ ...EMPTY_PROGRESS, ...partial });

let client: PGlite;
let db: Database;

beforeAll(async () => {
  client = new PGlite();
  const pglite = drizzle({ client, schema });
  // Apply the generated SQL migration, exactly what `pnpm db:migrate` runs on Neon.
  await migrate(pglite, { migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)) });
  db = pglite as unknown as Database;
});

afterAll(async () => {
  await client.close();
});

beforeEach(async () => {
  await db.delete(schema.user);
  const now = new Date();
  await db.insert(schema.user).values([
    { id: "u1", name: "Ada", email: "ada@example.com", createdAt: now, updatedAt: now },
    { id: "u2", name: "Grace", email: "grace@example.com", createdAt: now, updatedAt: now },
  ]);
});

describe("upsertProgress", () => {
  it("inserts new items and returns the merged server copy", async () => {
    const merged = await upsertProgress(
      db,
      "u1",
      state({
        lessons: { "lesson:scaling/load-balancing": { status: "started", updatedAt: 10 } },
        quizzes: { "lesson:scaling/load-balancing": { score: 3, total: 4, updatedAt: 11 } },
        exercises: { "exercise:leaderboard": { answer: "sorted sets", rubric: { "top-n": true }, updatedAt: 12 } },
      }),
    );
    expect(merged.lessons["lesson:scaling/load-balancing"]).toEqual({ status: "started", updatedAt: 10 });
    expect(merged.quizzes["lesson:scaling/load-balancing"]).toEqual({ score: 3, total: 4, updatedAt: 11 });
    expect(merged.exercises["exercise:leaderboard"]).toEqual({ answer: "sorted sets", rubric: { "top-n": true }, updatedAt: 12 });
  });

  it("overwrites when the incoming copy is newer", async () => {
    await upsertProgress(db, "u1", state({ lessons: { "lesson:a/x": { status: "started", updatedAt: 10 } }, exercises: { "exercise:e": { answer: "v1", rubric: {}, updatedAt: 10 } } }));
    const merged = await upsertProgress(db, "u1", state({ lessons: { "lesson:a/x": { status: "done", updatedAt: 20 } }, exercises: { "exercise:e": { answer: "v2", rubric: { a: true }, updatedAt: 20 } } }));
    expect(merged.lessons["lesson:a/x"]).toEqual({ status: "done", updatedAt: 20 });
    expect(merged.exercises["exercise:e"]).toEqual({ answer: "v2", rubric: { a: true }, updatedAt: 20 });
  });

  it("ignores an older or equally old incoming copy", async () => {
    await upsertProgress(db, "u1", state({ lessons: { "lesson:a/x": { status: "done", updatedAt: 20 } }, quizzes: { "case:c": { score: 4, total: 4, updatedAt: 20 } } }));
    const older = await upsertProgress(db, "u1", state({ lessons: { "lesson:a/x": { status: "started", updatedAt: 5 } }, quizzes: { "case:c": { score: 1, total: 4, updatedAt: 5 } } }));
    expect(older.lessons["lesson:a/x"]).toEqual({ status: "done", updatedAt: 20 });
    expect(older.quizzes["case:c"]).toEqual({ score: 4, total: 4, updatedAt: 20 });
    const tie = await upsertProgress(db, "u1", state({ quizzes: { "case:c": { score: 0, total: 4, updatedAt: 20 } } }));
    expect(tie.quizzes["case:c"].score).toBe(4);
  });

  it("merges a mixed batch item by item", async () => {
    await upsertProgress(db, "u1", state({ lessons: { "lesson:a/old": { status: "done", updatedAt: 50 }, "lesson:a/stale": { status: "started", updatedAt: 1 } } }));
    const merged = await upsertProgress(db, "u1", state({ lessons: { "lesson:a/old": { status: "started", updatedAt: 40 }, "lesson:a/stale": { status: "done", updatedAt: 60 }, "lesson:a/new": { status: "started", updatedAt: 70 } } }));
    expect(merged.lessons).toEqual({
      "lesson:a/old": { status: "done", updatedAt: 50 },
      "lesson:a/stale": { status: "done", updatedAt: 60 },
      "lesson:a/new": { status: "started", updatedAt: 70 },
    });
  });

  it("keeps each user's rows separate", async () => {
    await upsertProgress(db, "u1", state({ lessons: { "lesson:a/x": { status: "done", updatedAt: 100 } } }));
    const second = await upsertProgress(db, "u2", state({ lessons: { "lesson:a/x": { status: "started", updatedAt: 5 } } }));
    expect(second.lessons["lesson:a/x"]).toEqual({ status: "started", updatedAt: 5 });
    expect((await readProgress(db, "u1")).lessons["lesson:a/x"]).toEqual({ status: "done", updatedAt: 100 });
    expect(Object.keys((await readProgress(db, "u2")).lessons)).toEqual(["lesson:a/x"]);
  });

  it("handles an empty push as a plain read", async () => {
    await upsertProgress(db, "u1", state({ lessons: { "lesson:a/x": { status: "done", updatedAt: 1 } } }));
    const merged = await upsertProgress(db, "u1", EMPTY_PROGRESS);
    expect(Object.keys(merged.lessons)).toEqual(["lesson:a/x"]);
  });

  it("deletes a user's progress when the user is deleted", async () => {
    await upsertProgress(
      db,
      "u1",
      state({
        lessons: { "lesson:a/x": { status: "done", updatedAt: 1 } },
        quizzes: { "lesson:a/x": { score: 1, total: 2, updatedAt: 1 } },
        exercises: { "exercise:e": { answer: "x", rubric: {}, updatedAt: 1 } },
      }),
    );
    await upsertProgress(db, "u2", state({ lessons: { "lesson:a/x": { status: "done", updatedAt: 1 } } }));
    await db.delete(schema.user).where(eq(schema.user.id, "u1"));
    expect(await readProgress(db, "u1")).toEqual({ lessons: {}, quizzes: {}, exercises: {} });
    expect(Object.keys((await readProgress(db, "u2")).lessons)).toEqual(["lesson:a/x"]);
  });

  it("refuses rows for a user that does not exist", async () => {
    await expect(upsertProgress(db, "nobody", state({ lessons: { "lesson:a/x": { status: "done", updatedAt: 1 } } }))).rejects.toThrow();
  });
});
