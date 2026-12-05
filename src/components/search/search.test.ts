import { describe, expect, it } from "vitest";
import { buildIndex, SUGGESTED } from "./build-index";
import { flatten, group, normalise, score, search, step, terms, type Entry } from "./search";

const e = (t: string, s: string, k: Entry["k"] = "lesson"): Entry => ({ t, s, k, h: `/x/${t}` });

describe("normalising and splitting", () => {
  it("folds case, accents and punctuation, and drops duplicate words", () => {
    expect(normalise("  Caché-Aside, STAMPEDES! ")).toBe("cache aside stampedes");
    expect(terms("rate  rate LIMIT")).toEqual(["rate", "limit"]);
    expect(terms("   ")).toEqual([]);
  });
});

describe("ranking", () => {
  const index = [
    e("Caching strategies, invalidation and stampedes", "Place a cache and keep it from serving stale data."),
    e("Scaling the database, in order", "Apply the cheap steps first: indexes, pooling, replicas and caches."),
    e("Cache simulator", "Replay a skewed workload through a cache.", "lab"),
    e("Load balancing", "Choose between layer 4 and layer 7."),
  ];

  it("prefers a title match over a summary match", () => {
    const hits = search(index, "cache");
    expect(hits.map((h) => h.entry.t)).toEqual(["Cache simulator", "Caching strategies, invalidation and stampedes", "Scaling the database, in order"]);
    expect(hits[0].score).toBeGreaterThan(hits[2].score);
  });

  it("requires every word to match somewhere, in any order", () => {
    expect(search(index, "stampedes caching").map((h) => h.entry.t)).toEqual(["Caching strategies, invalidation and stampedes"]);
    expect(search(index, "cache kubernetes")).toEqual([]);
  });

  it("rewards a word-start match over an inner match", () => {
    const phrase = "data";
    expect(score(e("Data storage", ""), [phrase], phrase)).toBeGreaterThan(score(e("Metadata", ""), [phrase], phrase));
  });

  it("returns nothing for an empty query", () => {
    expect(search(index, "  ")).toEqual([]);
  });
});

describe("grouping and keyboard order", () => {
  const index = [e("Rate limiter", "token bucket", "lab"), e("Rate limiting and backpressure", "limiters"), e("Design a rate limiter", "public API", "exercise")];

  it("groups by kind, best group first, with the ranking kept inside", () => {
    const groups = group(search(index, "rate limiter"));
    expect(groups.map((g) => [g.label, g.hits.length])).toEqual([
      ["Labs", 1],
      ["Practice", 1],
      ["Lessons", 1],
    ]);
    expect(flatten(groups)[0].t).toBe("Rate limiter");
  });

  it("wraps the selection at both ends", () => {
    expect(step(-1, 1, 3)).toBe(0);
    expect(step(-1, -1, 3)).toBe(2);
    expect(step(2, 1, 3)).toBe(0);
    expect(step(0, -1, 3)).toBe(2);
    expect(step(0, 1, 0)).toBe(-1);
  });
});

describe("the real index", () => {
  const index = buildIndex();

  it("covers every kind with well-formed hrefs", () => {
    const kinds = new Set(index.map((x) => x.k));
    expect([...kinds].sort()).toEqual(["case", "exercise", "lab", "lesson", "path", "sheet", "track"]);
    for (const entry of index) expect(entry.h).toMatch(/^\/(learn|case-studies|labs|practice|reference)(\/[a-z0-9-]+)*$/);
    expect(index.find((x) => x.k === "lesson" && x.t.startsWith("Caching strategies"))?.h).toBe("/learn/scaling/caching-strategies");
  });

  it("finds the lesson and the lab for a two-word query", () => {
    const top = search(index, "error budget").slice(0, 3).map((h) => h.entry.h);
    expect(top).toContain("/labs/availability");
    expect(top).toContain("/learn/reliability/slos-and-error-budgets");
  });

  it("points every suggestion at a real entry", () => {
    for (const href of SUGGESTED) expect(index.some((x) => x.h === href)).toBe(true);
  });

  it("stays small", () => {
    const bytes = new TextEncoder().encode(JSON.stringify(index)).length;
    expect(bytes).toBeLessThan(40_000);
  });
});
