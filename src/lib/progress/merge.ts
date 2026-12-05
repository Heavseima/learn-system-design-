import type { ProgressState } from "./types";

function mergeRecords<T extends { updatedAt: number }>(
  a: Record<string, T>,
  b: Record<string, T>,
): Record<string, T> {
  const out: Record<string, T> = { ...a };
  for (const [key, value] of Object.entries(b)) {
    const existing = out[key];
    if (!existing || value.updatedAt > existing.updatedAt) out[key] = value;
  }
  return out;
}

/**
 * Last write wins per item. Pure and commutative for distinct timestamps, so
 * the browser and the server can each merge the other's copy and converge.
 * On an exact timestamp tie the first argument is kept.
 */
export function mergeProgress(a: ProgressState, b: ProgressState): ProgressState {
  return {
    lessons: mergeRecords(a.lessons, b.lessons),
    quizzes: mergeRecords(a.quizzes, b.quizzes),
    exercises: mergeRecords(a.exercises, b.exercises),
  };
}

/** Defensive parse of whatever was in storage or came over the wire. */
export function parseProgress(raw: unknown): ProgressState {
  const src = (raw && typeof raw === "object" ? raw : {}) as Partial<ProgressState>;
  const pick = <T extends { updatedAt: number }>(value: unknown): Record<string, T> => {
    if (!value || typeof value !== "object") return {};
    const out: Record<string, T> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (item && typeof item === "object" && typeof (item as T).updatedAt === "number") {
        out[key] = item as T;
      }
    }
    return out;
  };
  return {
    lessons: pick(src.lessons),
    quizzes: pick(src.quizzes),
    exercises: pick(src.exercises),
  };
}
