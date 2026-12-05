import { eq, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type { ProgressState } from "@/lib/progress/types";
import * as schema from "./schema";
import { exerciseAnswer, lessonProgress, quizResult } from "./schema";

/**
 * Any Drizzle Postgres database built from this schema: node-postgres on
 * Neon in production, PGlite in tests. The queries below use only portable
 * SQL so the same functions run on both.
 */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

/** Read the whole server copy for one user. */
export async function readProgress(db: Database, userId: string): Promise<ProgressState> {
  const [lessons, quizzes, exercises] = await Promise.all([
    db.select().from(lessonProgress).where(eq(lessonProgress.userId, userId)),
    db.select().from(quizResult).where(eq(quizResult.userId, userId)),
    db.select().from(exerciseAnswer).where(eq(exerciseAnswer.userId, userId)),
  ]);
  return {
    lessons: Object.fromEntries(lessons.map((row) => [row.itemId, { status: row.status, updatedAt: row.updatedAt }])),
    quizzes: Object.fromEntries(quizzes.map((row) => [row.itemId, { score: row.score, total: row.total, updatedAt: row.updatedAt }])),
    exercises: Object.fromEntries(exercises.map((row) => [row.itemId, { answer: row.answer, rubric: row.rubric, updatedAt: row.updatedAt }])),
  };
}

/**
 * Last write wins per item, decided inside Postgres: each row is an upsert
 * whose update only applies when the incoming updated_at is strictly newer
 * than the stored one. Two devices pushing at once cannot overwrite a newer
 * row with an older one, because there is no read-then-write window.
 * On an exact tie the stored row is kept.
 *
 * Returns the merged server copy, read in the same transaction.
 */
export async function upsertProgress(db: Database, userId: string, incoming: ProgressState): Promise<ProgressState> {
  const lessons = Object.entries(incoming.lessons).map(([itemId, value]) => ({ userId, itemId, status: value.status, updatedAt: value.updatedAt }));
  const quizzes = Object.entries(incoming.quizzes).map(([itemId, value]) => ({ userId, itemId, score: value.score, total: value.total, updatedAt: value.updatedAt }));
  const exercises = Object.entries(incoming.exercises).map(([itemId, value]) => ({ userId, itemId, answer: value.answer, rubric: value.rubric, updatedAt: value.updatedAt }));

  return db.transaction(async (tx) => {
    if (lessons.length > 0) {
      await tx
        .insert(lessonProgress)
        .values(lessons)
        .onConflictDoUpdate({
          target: [lessonProgress.userId, lessonProgress.itemId],
          set: { status: sql`excluded.status`, updatedAt: sql`excluded.updated_at` },
          setWhere: sql`excluded.updated_at > ${lessonProgress.updatedAt}`,
        });
    }
    if (quizzes.length > 0) {
      await tx
        .insert(quizResult)
        .values(quizzes)
        .onConflictDoUpdate({
          target: [quizResult.userId, quizResult.itemId],
          set: { score: sql`excluded.score`, total: sql`excluded.total`, updatedAt: sql`excluded.updated_at` },
          setWhere: sql`excluded.updated_at > ${quizResult.updatedAt}`,
        });
    }
    if (exercises.length > 0) {
      await tx
        .insert(exerciseAnswer)
        .values(exercises)
        .onConflictDoUpdate({
          target: [exerciseAnswer.userId, exerciseAnswer.itemId],
          set: { answer: sql`excluded.answer`, rubric: sql`excluded.rubric`, updatedAt: sql`excluded.updated_at` },
          setWhere: sql`excluded.updated_at > ${exerciseAnswer.updatedAt}`,
        });
    }
    return readProgress(tx as unknown as Database, userId);
  });
}
