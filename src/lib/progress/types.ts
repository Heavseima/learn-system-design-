/**
 * Progress is local-first: it lives in the browser and is merged with the
 * server copy when the learner signs in. Keys are the stable ids from
 * src/content/types.ts (lesson:<track>/<slug>, case:<slug>, exercise:<slug>).
 * updatedAt is epoch milliseconds and decides every merge.
 */
export interface LessonProgress {
  status: "started" | "done";
  updatedAt: number;
}

export interface QuizResult {
  score: number;
  total: number;
  updatedAt: number;
}

export interface ExerciseAnswer {
  answer: string;
  /** Rubric item id to whether the learner judged it covered. */
  rubric: Record<string, boolean>;
  updatedAt: number;
}

export interface ProgressState {
  lessons: Record<string, LessonProgress>;
  quizzes: Record<string, QuizResult>;
  exercises: Record<string, ExerciseAnswer>;
}

export const EMPTY_PROGRESS: ProgressState = Object.freeze({
  lessons: Object.freeze({}),
  quizzes: Object.freeze({}),
  exercises: Object.freeze({}),
}) as ProgressState;
