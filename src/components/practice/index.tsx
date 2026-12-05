/**
 * Practice components used inside content/practice/*.mdx.
 * A plain module so the server-side MDX map can import it: the components
 * themselves live in a client file, the pure logic in answer.ts.
 */
export { AnswerPad, ModelAnswer, Rubric } from "./client";
export type { RubricItem } from "./client";
