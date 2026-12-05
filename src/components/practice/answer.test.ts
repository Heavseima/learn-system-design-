import { describe, expect, it } from "vitest";
import { countWords, coveredCount, hasWritten, needsSave, withAnswer, withTick } from "./answer";

describe("withAnswer", () => {
  it("keeps the stored rubric ticks", () => {
    const current = { answer: "old", rubric: { "atomic-op": true, "headers": true } };
    expect(withAnswer(current, "new")).toEqual({ answer: "new", rubric: { "atomic-op": true, "headers": true } });
  });

  it("starts an empty rubric when nothing is stored", () => {
    expect(withAnswer(undefined, "first")).toEqual({ answer: "first", rubric: {} });
  });

  it("does not mutate the stored record", () => {
    const current = Object.freeze({ answer: "a", rubric: Object.freeze({ x: true }) });
    const next = withAnswer(current, "b");
    expect(next.rubric).not.toBe(current.rubric);
  });
});

describe("withTick", () => {
  it("keeps the stored answer text", () => {
    const current = { answer: "my design", rubric: {} };
    expect(withTick(current, "partition-key", true)).toEqual({ answer: "my design", rubric: { "partition-key": true } });
  });

  it("keeps the other ticks and drops a cleared one", () => {
    const current = { answer: "a", rubric: { one: true, two: true } };
    expect(withTick(current, "one", false)).toEqual({ answer: "a", rubric: { two: true } });
  });

  it("works with nothing stored", () => {
    expect(withTick(undefined, "one", true)).toEqual({ answer: "", rubric: { one: true } });
  });

  it("composes with withAnswer in either order without losing either field", () => {
    const afterTick = withTick({ answer: "draft", rubric: {} }, "one", true);
    expect(withAnswer(afterTick, "draft, longer")).toEqual({ answer: "draft, longer", rubric: { one: true } });
    const afterAnswer = withAnswer({ answer: "draft", rubric: { one: true } }, "draft, longer");
    expect(withTick(afterAnswer, "two", true)).toEqual({ answer: "draft, longer", rubric: { one: true, two: true } });
  });
});

describe("needsSave", () => {
  it("skips a write that changes nothing", () => {
    expect(needsSave({ answer: "same", rubric: {} }, "same")).toBe(false);
    expect(needsSave(undefined, "")).toBe(false);
  });

  it("saves new text, including clearing it", () => {
    expect(needsSave({ answer: "text", rubric: {} }, "")).toBe(true);
    expect(needsSave(undefined, "a")).toBe(true);
  });
});

describe("countWords", () => {
  it("counts words separated by any whitespace", () => {
    expect(countWords("Token bucket\nper key,\tin Redis")).toBe(6);
  });

  it("ignores leading, trailing and repeated whitespace", () => {
    expect(countWords("   ")).toBe(0);
    expect(countWords("")).toBe(0);
    expect(countWords("  one   two  ")).toBe(2);
  });

  it("does not count bare punctuation or list bullets", () => {
    expect(countWords("- limits\n- 429 -> retry")).toBe(3);
  });

  it("counts numbers and non-Latin words", () => {
    expect(countWords("10,000 rps über café")).toBe(4);
  });
});

describe("hasWritten", () => {
  it("is false for whitespace and missing text", () => {
    expect(hasWritten(undefined)).toBe(false);
    expect(hasWritten(null)).toBe(false);
    expect(hasWritten(" \n\t")).toBe(false);
    expect(hasWritten("x")).toBe(true);
  });
});

describe("coveredCount", () => {
  it("counts ticked items in the current rubric only", () => {
    const items = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(coveredCount(items, { a: true, c: true, removed: true })).toBe(2);
    expect(coveredCount(items, { a: false })).toBe(0);
    expect(coveredCount(items, undefined)).toBe(0);
  });
});
