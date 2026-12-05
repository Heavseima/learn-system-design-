import { describe, expect, it } from "vitest";
import { mergeProgress, parseProgress } from "./merge";
import { EMPTY_PROGRESS, type ProgressState } from "./types";

const state = (partial: Partial<ProgressState>): ProgressState => ({ ...EMPTY_PROGRESS, ...partial });

describe("mergeProgress", () => {
  it("keeps the newer copy of each item", () => {
    const local = state({ lessons: { "lesson:a/x": { status: "started", updatedAt: 10 } } });
    const server = state({ lessons: { "lesson:a/x": { status: "done", updatedAt: 20 } } });
    expect(mergeProgress(local, server).lessons["lesson:a/x"].status).toBe("done");
    expect(mergeProgress(server, local).lessons["lesson:a/x"].status).toBe("done");
  });

  it("unions items that exist on one side only", () => {
    const local = state({ quizzes: { "lesson:a/x": { score: 3, total: 4, updatedAt: 5 } } });
    const server = state({ exercises: { "exercise:y": { answer: "draft", rubric: {}, updatedAt: 7 } } });
    const merged = mergeProgress(local, server);
    expect(Object.keys(merged.quizzes)).toEqual(["lesson:a/x"]);
    expect(Object.keys(merged.exercises)).toEqual(["exercise:y"]);
  });

  it("does not mutate its inputs", () => {
    const local = state({ lessons: { a: { status: "started", updatedAt: 1 } } });
    const server = state({ lessons: { a: { status: "done", updatedAt: 2 } } });
    mergeProgress(local, server);
    expect(local.lessons.a.status).toBe("started");
  });
});

describe("parseProgress", () => {
  it("drops malformed entries and tolerates junk", () => {
    expect(parseProgress(null)).toEqual({ lessons: {}, quizzes: {}, exercises: {} });
    const parsed = parseProgress({ lessons: { ok: { status: "done", updatedAt: 1 }, bad: "nope" }, quizzes: 7 });
    expect(Object.keys(parsed.lessons)).toEqual(["ok"]);
    expect(parsed.quizzes).toEqual({});
  });
});
