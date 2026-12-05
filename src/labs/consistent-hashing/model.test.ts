import { describe, expect, it } from "vitest";
import { arcShares, assign, buildRing, compare, keyPositions, murmur3, nodeName, ownerByModulo, ownerOnRing, spread, sweep } from "./model";

describe("murmur3 (x86, 32-bit) against published test vectors", () => {
  it.each([
    ["", 0, 0x00000000],
    ["", 1, 0x514e28b7],
    ["", 0xffffffff, 0x81f16f39],
    ["a", 0, 0x3c2569b2],
    ["abc", 0, 0xb3dd93fa],
    ["abcd", 0, 0x43ed676a],
    ["hello", 0, 0x248bfa47],
    ["Hello, world!", 0, 0xc0363e43],
    ["The quick brown fox jumps over the lazy dog", 0, 0x2e4ff723],
  ])("murmur3(%j, %d)", (text, seed, expected) => {
    expect(murmur3(text, seed)).toBe(expected);
  });

  it("spreads sequential keys evenly over the ring", () => {
    const keys = keyPositions(100_000);
    const buckets = new Array(16).fill(0);
    for (const k of keys) buckets[k >>> 28]++;
    for (const b of buckets) expect(Math.abs(b - 6250)).toBeLessThan(6250 * 0.05);
  });
});

const nodes = (n: number) => Array.from({ length: n }, (_, i) => nodeName(i));

describe("ring lookup", () => {
  it("owns a key by the first token clockwise, wrapping at the top", () => {
    const ring = [
      { position: 100, node: "a", replica: 0 },
      { position: 200, node: "b", replica: 0 },
    ];
    expect(ownerOnRing(ring, 50)).toBe("a");
    expect(ownerOnRing(ring, 100)).toBe("a");
    expect(ownerOnRing(ring, 101)).toBe("b");
    expect(ownerOnRing(ring, 4e9)).toBe("a");
  });

  it("is a pure function of membership, whatever order nodes are listed in", () => {
    const keys = keyPositions(2000);
    const a = assign(["node-1", "node-2", "node-3"], 20, keys).owners;
    const b = assign(["node-3", "node-1", "node-2"], 20, keys).owners;
    expect(a).toEqual(b);
  });

  it("gives each node vnodes tokens and arcs that sum to the whole ring", () => {
    const ring = buildRing(nodes(5), 40);
    expect(ring.length).toBe(200);
    const total = [...arcShares(ring).values()].reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(1, 9);
  });
});

describe("keys moved on a membership change", () => {
  const keys = keyPositions(10_000);

  it("adding a fifth node moves about 1/5 on the ring and about 4/5 with modulo", () => {
    const c = compare(nodes(4), nodes(5), 100, keys);
    expect(c.expectedRingShare).toBeCloseTo(0.2, 9);
    expect(c.movedRing / keys.length).toBeGreaterThan(0.15);
    expect(c.movedRing / keys.length).toBeLessThan(0.25);
    // hash mod 4 equals hash mod 5 for 1 key in 5 (the residues agree on 4 of every 20 values).
    expect(c.movedModulo / keys.length).toBeGreaterThan(0.77);
    expect(c.movedModulo / keys.length).toBeLessThan(0.83);
  });

  it("on the ring, every moved key moves to the new node and nowhere else", () => {
    const before = assign(nodes(4), 100, keys).owners;
    const after = assign(nodes(5), 100, keys).owners;
    for (let i = 0; i < keys.length; i++) if (before[i] !== after[i]) expect(after[i]).toBe("node-5");
  });

  it("removing a node moves exactly the keys it held on the ring", () => {
    const members = nodes(6);
    const before = assign(members, 50, keys);
    const without = members.filter((n) => n !== "node-3");
    const c = compare(members, without, 50, keys);
    expect(c.movedRing).toBe(before.spread.counts.get("node-3"));
    expect(c.expectedRingShare).toBeCloseTo(1 / 6, 9);
  });

  it("matches the modulo hand calculation exactly on a known key", () => {
    const p = murmur3("key-0");
    expect(ownerByModulo(nodes(4), p)).toBe(nodeName(p % 4));
  });
});

describe("virtual nodes even out the load", () => {
  const keys = keyPositions(10_000);

  it("narrows max over mean as vnodes grow", () => {
    const s = sweep(nodes(8), keys, [1, 200]);
    expect(s[0].peakToMean).toBeGreaterThan(1.5);
    expect(s[1].peakToMean).toBeLessThan(1.15);
  });

  it("computes spread statistics by hand", () => {
    // counts 1, 2, 3 over three nodes: mean 2, max 3, sd sqrt(2/3).
    const sp = spread(["a", "b", "c"], ["a", "b", "b", "c", "c", "c"]);
    expect(sp.mean).toBe(2);
    expect(sp.peakToMean).toBe(1.5);
    expect(sp.cv).toBeCloseTo(Math.sqrt(2 / 3) / 2, 12);
  });
});

describe("the numbers quoted in the lab's notes", () => {
  it("node-5 joining four nodes with one token moves 2.3% on the ring and 79% with modulo", () => {
    const keys = keyPositions(10_000);
    const c = compare(nodes(4), nodes(5), 1, keys);
    expect(c.movedRing).toBe(229);
    expect(c.movedModulo).toBe(7935);
    const counts = assign(nodes(5), 1, keys).spread.counts;
    expect(counts.get("node-2")! / counts.get("node-3")!).toBeGreaterThan(6);
  });
});
