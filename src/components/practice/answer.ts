import type { ExerciseAnswer } from "@/lib/progress/types";

/**
 * Pure helpers behind the practice components. The answer text and the rubric
 * ticks share one progress record, and saveExercise replaces the whole record,
 * so every write starts from the stored copy and changes only its own field.
 */

export type ExerciseRecord = Pick<ExerciseAnswer, "answer" | "rubric">;

/** The id of the answer textarea, so the model answer can send the learner back to it. */
export const PAD_ID = "answer-pad";

/** The record with new answer text and the stored ticks kept. */
export function withAnswer(current: ExerciseRecord | undefined, answer: string): ExerciseRecord {
  return { answer, rubric: { ...(current?.rubric ?? {}) } };
}

/** The record with one rubric item ticked or cleared and the stored answer kept. Cleared items are dropped. */
export function withTick(current: ExerciseRecord | undefined, itemId: string, covered: boolean): ExerciseRecord {
  const rubric = { ...(current?.rubric ?? {}) };
  if (covered) rubric[itemId] = true;
  else delete rubric[itemId];
  return { answer: current?.answer ?? "", rubric };
}

/** Whether writing this answer would change what is stored. */
export function needsSave(current: ExerciseRecord | undefined, answer: string): boolean {
  return (current?.answer ?? "") !== answer;
}

/** Words as a reader would count them: runs of text that contain a letter or a digit. */
export function countWords(text: string): number {
  let count = 0;
  for (const token of text.split(/\s+/)) if (/[\p{L}\p{N}]/u.test(token)) count++;
  return count;
}

/** True once the learner has written anything other than whitespace. */
export function hasWritten(answer: string | null | undefined): boolean {
  return (answer ?? "").trim().length > 0;
}

/** How many of these items are ticked. Ticks for ids no longer in the rubric are ignored. */
export function coveredCount(items: { id: string }[], rubric: Record<string, boolean> | undefined): number {
  return items.reduce((sum, item) => sum + (rubric?.[item.id] ? 1 : 0), 0);
}
