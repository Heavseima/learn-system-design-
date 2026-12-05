import { z } from "zod";
import type { ProgressState } from "@/lib/progress/types";

/**
 * The wire format for progress sync, shared by the server action (which
 * rejects anything outside it) and the browser (which leaves invalid local
 * items out of a push instead of failing the whole batch forever).
 */

export const LIMITS = {
  idLength: 160,
  /** Per kind, per push. The curriculum has a few hundred items; this leaves room. */
  items: 1000,
  answerLength: 20_000,
  rubricItems: 64,
  rubricKeyLength: 80,
  quizTotal: 200,
  /** Clock skew tolerated before an item counts as "from the future" and is refused. */
  futureSkewMs: 24 * 60 * 60 * 1000,
} as const;

// Stable ids from src/content/types.ts: lesson:<track>/<slug>, case:<slug>, exercise:<slug>.
const ID_PATTERN = /^(lesson:[a-z0-9-]+\/[a-z0-9-]+|case:[a-z0-9-]+|exercise:[a-z0-9-]+)$/;

export const itemId = z.string().max(LIMITS.idLength).regex(ID_PATTERN);

const updatedAt = () =>
  z
    .number()
    .int()
    .nonnegative()
    .refine((value) => value <= Date.now() + LIMITS.futureSkewMs, "updatedAt is in the future");

export const lessonEntry = z.object({ status: z.enum(["started", "done"]), updatedAt: updatedAt() }).strict();

export const quizEntry = z
  .object({
    score: z.number().int().nonnegative(),
    total: z.number().int().positive().max(LIMITS.quizTotal),
    updatedAt: updatedAt(),
  })
  .strict()
  .refine((value) => value.score <= value.total, "score is above total");

export const exerciseEntry = z
  .object({
    answer: z.string().max(LIMITS.answerLength),
    rubric: z
      .record(z.string().min(1).max(LIMITS.rubricKeyLength), z.boolean())
      .refine((value) => Object.keys(value).length <= LIMITS.rubricItems, "too many rubric items"),
    updatedAt: updatedAt(),
  })
  .strict();

const bounded = <T extends z.ZodType>(entry: T) =>
  z.record(itemId, entry).refine((value) => Object.keys(value).length <= LIMITS.items, "too many items");

export const progressPayload = z
  .object({
    lessons: bounded(lessonEntry),
    quizzes: bounded(quizEntry),
    exercises: bounded(exerciseEntry),
  })
  .strict();

export type ProgressPayload = z.infer<typeof progressPayload>;

/**
 * Keep only the entries that would pass validation, so one bad local item
 * (an id from an old build, an answer over the cap) never blocks the rest.
 */
export function sanitizeForPush(state: ProgressState): ProgressState {
  const keep = <T>(record: Record<string, T>, entry: z.ZodType): Record<string, T> => {
    const out: Record<string, T> = {};
    for (const [key, value] of Object.entries(record)) {
      if (itemId.safeParse(key).success && entry.safeParse(value).success) out[key] = value;
    }
    return out;
  };
  return {
    lessons: keep(state.lessons, lessonEntry),
    quizzes: keep(state.quizzes, quizEntry),
    exercises: keep(state.exercises, exerciseEntry),
  };
}

/**
 * Split a state into pushes that each stay under the per-kind item cap and
 * well under the 1 MB Server Action body limit (exercise answers can be long).
 */
export function chunkForPush(state: ProgressState, maxItems: number = LIMITS.items, maxBytes = 512_000): ProgressState[] {
  const chunks: ProgressState[] = [];
  let current: ProgressState = { lessons: {}, quizzes: {}, exercises: {} };
  let count = { lessons: 0, quizzes: 0, exercises: 0 };
  let bytes = 0;
  for (const kind of ["lessons", "quizzes", "exercises"] as const) {
    for (const [key, value] of Object.entries(state[kind])) {
      const size = JSON.stringify(value).length * 3 + key.length + 8; // worst case UTF-8
      if (count[kind] >= maxItems || (bytes > 0 && bytes + size > maxBytes)) {
        chunks.push(current);
        current = { lessons: {}, quizzes: {}, exercises: {} };
        count = { lessons: 0, quizzes: 0, exercises: 0 };
        bytes = 0;
      }
      (current[kind] as Record<string, unknown>)[key] = value;
      count[kind] += 1;
      bytes += size;
    }
  }
  if (bytes > 0) chunks.push(current);
  return chunks;
}

/** Items in `local` that the server copy does not have, or has an older version of. */
export function newerThan(local: ProgressState, server: ProgressState): ProgressState {
  const pick = <T extends { updatedAt: number }>(a: Record<string, T>, b: Record<string, T>) => {
    const out: Record<string, T> = {};
    for (const [key, value] of Object.entries(a)) {
      if (!b[key] || value.updatedAt > b[key].updatedAt) out[key] = value;
    }
    return out;
  };
  return {
    lessons: pick(local.lessons, server.lessons),
    quizzes: pick(local.quizzes, server.quizzes),
    exercises: pick(local.exercises, server.exercises),
  };
}

export const isEmpty = (state: ProgressState) =>
  Object.keys(state.lessons).length + Object.keys(state.quizzes).length + Object.keys(state.exercises).length === 0;
