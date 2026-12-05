import { describe, expect, it } from "vitest";
import { EMPTY_PROGRESS, type ProgressState } from "@/lib/progress/types";
import { chunkForPush, isEmpty, LIMITS, newerThan, progressPayload, sanitizeForPush } from "./schema";

const state = (partial: Partial<ProgressState>): ProgressState => ({ ...EMPTY_PROGRESS, ...partial });
const ok = (value: unknown) => progressPayload.safeParse(value).success;

describe("progressPayload", () => {
  it("accepts a well-formed push of every kind", () => {
    expect(
      ok({
        lessons: { "lesson:scaling/load-balancing": { status: "done", updatedAt: 1 }, "case:url-shortener": { status: "started", updatedAt: 2 } },
        quizzes: { "lesson:scaling/load-balancing": { score: 0, total: 4, updatedAt: 3 } },
        exercises: { "exercise:leaderboard": { answer: "", rubric: { "top-n": false }, updatedAt: 4 } },
      }),
    ).toBe(true);
    expect(ok(EMPTY_PROGRESS)).toBe(true);
  });

  it("rejects ids outside the stable id format", () => {
    for (const id of ["lesson:no-slash", "lesson:a/b/c", "quiz:x", "case:Upper", "exercise:", "case:a b", "../etc", "lesson:a/" + "x".repeat(LIMITS.idLength)]) {
      expect(ok(state({ lessons: { [id]: { status: "done", updatedAt: 1 } } })), id).toBe(false);
    }
  });

  it("rejects bad timestamps", () => {
    const at = (updatedAt: unknown) => ok({ ...EMPTY_PROGRESS, lessons: { "case:x": { status: "done", updatedAt } } });
    expect(at(-1)).toBe(false);
    expect(at(1.5)).toBe(false);
    expect(at("1")).toBe(false);
    expect(at(Number.NaN)).toBe(false);
    expect(at(Date.now() + LIMITS.futureSkewMs + 60_000)).toBe(false);
    expect(at(Date.now() + 60_000)).toBe(true);
  });

  it("rejects unknown statuses, impossible scores and extra fields", () => {
    expect(ok({ ...EMPTY_PROGRESS, lessons: { "case:x": { status: "skipped", updatedAt: 1 } } })).toBe(false);
    expect(ok({ ...EMPTY_PROGRESS, quizzes: { "case:x": { score: 5, total: 4, updatedAt: 1 } } })).toBe(false);
    expect(ok({ ...EMPTY_PROGRESS, quizzes: { "case:x": { score: 1, total: 0, updatedAt: 1 } } })).toBe(false);
    expect(ok({ ...EMPTY_PROGRESS, quizzes: { "case:x": { score: 1, total: LIMITS.quizTotal + 1, updatedAt: 1 } } })).toBe(false);
    expect(ok({ ...EMPTY_PROGRESS, lessons: { "case:x": { status: "done", updatedAt: 1, userId: "someone-else" } } })).toBe(false);
    expect(ok({ ...EMPTY_PROGRESS, userId: "someone-else" })).toBe(false);
  });

  it("caps answer length, rubric size and item counts", () => {
    const exercise = (answer: string, rubric: Record<string, boolean> = {}) => ok({ ...EMPTY_PROGRESS, exercises: { "exercise:x": { answer, rubric, updatedAt: 1 } } });
    expect(exercise("a".repeat(LIMITS.answerLength))).toBe(true);
    expect(exercise("a".repeat(LIMITS.answerLength + 1))).toBe(false);
    const rubric = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`r${i}`, true]));
    expect(exercise("", rubric(LIMITS.rubricItems))).toBe(true);
    expect(exercise("", rubric(LIMITS.rubricItems + 1))).toBe(false);
    expect(exercise("", { [""]: true })).toBe(false);

    const many = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`case:c${i}`, { status: "done", updatedAt: 1 }]));
    expect(ok({ ...EMPTY_PROGRESS, lessons: many(LIMITS.items) })).toBe(true);
    expect(ok({ ...EMPTY_PROGRESS, lessons: many(LIMITS.items + 1) })).toBe(false);
  });

  it("rejects junk", () => {
    for (const junk of [null, undefined, 7, "x", [], { lessons: [] }, { lessons: {}, quizzes: {} }]) expect(ok(junk)).toBe(false);
  });
});

describe("sanitizeForPush", () => {
  it("drops only the invalid entries", () => {
    const clean = sanitizeForPush(
      state({
        lessons: { "case:good": { status: "done", updatedAt: 1 }, "bad id": { status: "done", updatedAt: 1 } },
        exercises: { "exercise:long": { answer: "a".repeat(LIMITS.answerLength + 1), rubric: {}, updatedAt: 1 }, "exercise:ok": { answer: "fine", rubric: {}, updatedAt: 1 } },
      }),
    );
    expect(Object.keys(clean.lessons)).toEqual(["case:good"]);
    expect(Object.keys(clean.exercises)).toEqual(["exercise:ok"]);
    expect(ok(clean)).toBe(true);
  });
});

describe("newerThan", () => {
  it("keeps local items the server lacks or holds an older copy of", () => {
    const local = state({ lessons: { "case:a": { status: "done", updatedAt: 5 }, "case:b": { status: "done", updatedAt: 5 }, "case:c": { status: "started", updatedAt: 1 } } });
    const server = state({ lessons: { "case:a": { status: "started", updatedAt: 4 }, "case:b": { status: "done", updatedAt: 5 }, "case:c": { status: "done", updatedAt: 9 } } });
    expect(Object.keys(newerThan(local, server).lessons)).toEqual(["case:a"]);
    expect(isEmpty(newerThan(server, server))).toBe(true);
  });
});

describe("chunkForPush", () => {
  it("splits by item count and keeps every item exactly once", () => {
    const lessons = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`case:c${i}`, { status: "done" as const, updatedAt: i }]));
    const chunks = chunkForPush(state({ lessons }), 10);
    expect(chunks.map((c) => Object.keys(c.lessons).length)).toEqual([10, 10, 5]);
    expect(chunks.every((c) => ok(c))).toBe(true);
  });

  it("splits by size so long answers stay under the request limit", () => {
    const exercises = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`exercise:e${i}`, { answer: "a".repeat(LIMITS.answerLength), rubric: {}, updatedAt: i }]));
    const chunks = chunkForPush(state({ exercises }));
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.reduce((n, c) => n + Object.keys(c.exercises).length, 0)).toBe(30);
    for (const chunk of chunks) expect(JSON.stringify(chunk).length).toBeLessThan(1_000_000);
  });

  it("returns nothing for an empty state", () => {
    expect(chunkForPush(EMPTY_PROGRESS)).toEqual([]);
  });
});
