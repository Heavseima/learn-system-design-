import type { ReactNode } from "react";

/**
 * Practice components used inside content/practice/*.mdx.
 * Integration point owned by the practice workstream: keep these three export
 * names and prop shapes, replace the bodies.
 */

export interface RubricItem {
  /** Stable within the exercise; saved with the learner's self-assessment. */
  id: string;
  /** What a strong answer covers, as one checkable statement. */
  text: string;
}

/** Where the learner writes their design before opening the model answer. */
export function AnswerPad() {
  return null;
}

/** The self-assessment checklist for an exercise. */
export function Rubric({ items }: { items: RubricItem[] }) {
  return (
    <ul>
      {items.map((item) => (
        <li key={item.id}>{item.text}</li>
      ))}
    </ul>
  );
}

/** The worked answer, closed until the learner asks for it. */
export function ModelAnswer({ children }: { children: ReactNode }) {
  return (
    <details>
      <summary>Show a model answer</summary>
      {children}
    </details>
  );
}
