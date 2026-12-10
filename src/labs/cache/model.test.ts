import { describe, expect, it } from "vitest";
import { arrivalsInWindow, averageLatency, DEFAULTS, idealHitRatio, makeCache, rankBins, replay, runAll, stampede, zipfProbabilities, zipfStream, type Policy } from "./model";

const reads = (policy: Policy, capacity: number, keys: number[], ttl = 0, times?: number[]) => {
  const c = makeCache(policy, capacity, ttl);
  return keys.map((k, i) => c.read(k, times ? times[i] : i));
};

describe("eviction policies on hand-traced sequences", () => {
  // Capacity 2. Read 1, 2, 1, 3, then 2 and 1 again.
  const seq = [1, 2, 1, 3, 2, 1];

  it("LRU evicts the least recently used", () => {
    // 3 evicts 2 (1 was touched more recently), so 2 misses and evicts 1, then 1 misses.
    expect(reads("lru", 2, seq)).toEqual([false, false, true, false, false, false]);
  });

  it("FIFO evicts the oldest insert, whatever was read since", () => {
    // 3 evicts 1 (inserted first), so 2 hits and 1 misses.
    expect(reads("fifo", 2, seq)).toEqual([false, false, true, false, true, false]);
  });

  it("LFU evicts the least frequently used", () => {
    // 3 evicts 2 (count 1 against 1's count 2); 2 then evicts 3 (count 1, older than nothing else at 1); 1 hits.
    expect(reads("lfu", 2, seq)).toEqual([false, false, true, false, false, true]);
  });

  it("keeps a crawler's one-off reads from pushing out a popular key under LFU but not LRU", () => {
    const seq2 = [0, 0, 0, 0, 1, 2, 3, 0];
    expect(reads("lfu", 2, seq2).at(-1)).toBe(true);
    expect(reads("lru", 2, seq2).at(-1)).toBe(false);
  });

  it("expires entries after the TTL", () => {
    expect(reads("lru", 10, [7, 7, 7], 1, [0, 0.5, 1.5])).toEqual([false, true, false]);
    expect(reads("lfu", 10, [7, 7, 7], 1, [0, 0.5, 1.5])).toEqual([false, true, false]);
    expect(reads("fifo", 10, [7, 7, 7], 1, [0, 0.5, 1.0])).toEqual([false, true, false]);
  });

  it("never holds more than its capacity", () => {
    const stream = zipfStream(500, 0.8, 5000, 3);
    for (const policy of ["lru", "lfu", "fifo"] as Policy[]) {
      const c = makeCache(policy, 50, 2);
      stream.forEach((k, i) => {
        c.read(k, i / 100);
        expect(c.size).toBeLessThanOrEqual(50);
      });
    }
  });
});

describe("the Zipf workload", () => {
  it("normalises and is uniform at skew 0", () => {
    const p = zipfProbabilities(1000, 1);
    expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    // Key 1 is twice as popular as key 2 at s = 1.
    expect(p[0] / p[1]).toBeCloseTo(2, 12);
    const u = zipfProbabilities(100, 0);
    expect(u[0]).toBeCloseTo(0.01, 12);
    expect(u[99]).toBeCloseTo(0.01, 12);
  });

  it("draws keys at their probabilities", () => {
    const p = zipfProbabilities(1000, 1);
    const s = zipfStream(1000, 1, 200_000, 5);
    let top = 0;
    for (const k of s) if (k === 0) top++;
    expect(top / 200_000).toBeCloseTo(p[0], 2);
  });
});

describe("hit ratio", () => {
  it("with room for every key, only first reads miss", () => {
    const stream = zipfStream(200, 1, 5000, 9);
    const distinct = new Set(stream).size;
    const r = replay("lru", stream, { capacity: 200, ttlS: 0, rate: 100 });
    expect(r.overall).toBeCloseTo(1 - distinct / 5000, 12);
  });

  it("LFU approaches the ideal of holding the top C keys; LRU and FIFO sit below it", () => {
    const [lru, lfu, fifo] = runAll(DEFAULTS);
    const ideal = idealHitRatio(DEFAULTS.keys, DEFAULTS.skew, DEFAULTS.capacity);
    expect(lfu.steady).toBeGreaterThan(ideal - 0.04);
    expect(lfu.steady).toBeLessThan(ideal + 0.02);
    expect(lru.steady).toBeLessThan(lfu.steady);
    expect(fifo.steady).toBeLessThanOrEqual(lru.steady + 0.01);
  });

  it("rises with cache size and with skew", () => {
    const at = (over: Partial<typeof DEFAULTS>) => runAll({ ...DEFAULTS, ...over })[0].steady;
    expect(at({ capacity: 100 })).toBeLessThan(at({ capacity: 500 }));
    expect(at({ capacity: 500 })).toBeLessThan(at({ capacity: 2000 }));
    expect(at({ skew: 0.6 })).toBeLessThan(at({ skew: 1 }));
    expect(at({ skew: 1 })).toBeLessThan(at({ skew: 1.3 }));
  });

  it("falls when a short TTL forces reloads", () => {
    const none = runAll({ ...DEFAULTS, ttlS: 0 })[0].steady;
    const short = runAll({ ...DEFAULTS, ttlS: 2 })[0].steady;
    expect(short).toBeLessThan(none);
  });

  it("produces one point per window", () => {
    expect(runAll(DEFAULTS)[0].series).toHaveLength(40);
  });
});

describe("the lesson's worked examples", () => {
  it("h = 0.9, 0.5 ms cache, 50 ms database gives 5.5 ms and 10% of reads on the database", () => {
    expect(averageLatency(0.9, 0.5, 50)).toBeCloseTo(5.5, 12);
    expect(1 - 0.9).toBeCloseTo(0.1, 12);
  });

  it("a key read 2,000 times a second with a 200 ms rebuild starts about 400 rebuilds", () => {
    const inputs = { readsPerSec: 2000, rebuildMs: 200, instances: 8 };
    expect(arrivalsInWindow(inputs)).toBe(400);
    expect(stampede("none", inputs).rebuilds).toBe(400);
  });

  it("3,000 reads a second and a 300 ms rebuild gives about 900, one per instance when coalesced", () => {
    const inputs = { readsPerSec: 3000, rebuildMs: 300, instances: 12 };
    expect(stampede("none", inputs).rebuilds).toBe(900);
    const c = stampede("coalesce", inputs);
    expect(c.rebuilds).toBe(12);
    expect(c.waited).toBe(888);
    const s = stampede("swr", inputs);
    expect(s.rebuilds).toBe(1);
    expect(s.waited).toBe(0);
    expect(s.stale).toBe(900);
  });

  it("cannot coalesce into fewer rebuilds than instances that saw a read", () => {
    // 10 reads/s, 200 ms: 2 reads in the window, so 2 rebuilds whatever the fleet size.
    expect(stampede("coalesce", { readsPerSec: 10, rebuildMs: 200, instances: 50 }).rebuilds).toBe(2);
  });

  it("accounts for every read in the window", () => {
    const inputs = { readsPerSec: 1234, rebuildMs: 170, instances: 4 };
    const w = arrivalsInWindow(inputs);
    for (const strategy of ["none", "coalesce", "swr"] as const) {
      const r = stampede(strategy, inputs);
      const inWindow = r.outcomes.filter((o) => o !== "hit").length;
      expect(inWindow).toBe(w);
    }
  });
});

describe("rank bins", () => {
  it("cover every key once and all of the demand", () => {
    const bins = rankBins(10_000, 1, [0, 1, 2]);
    expect(bins[0].from).toBe(1);
    expect(bins.at(-1)!.to).toBe(10_000);
    for (let i = 1; i < bins.length; i++) expect(bins[i].from).toBe(bins[i - 1].to + 1);
    expect(bins.reduce((a, b) => a + b.demand, 0)).toBeCloseTo(1, 9);
    expect(bins[0].cached).toBe(1);
  });
});

describe("the numbers quoted in the lab's notes", () => {
  const steady = (over: Partial<typeof DEFAULTS>) => runAll({ ...DEFAULTS, ...over }).map((r) => r.steady);

  it("defaults: LRU near 59%, LFU near 66%, ceiling near 69%", () => {
    const [lru, lfu] = steady({});
    expect(lru).toBeCloseTo(0.59, 2);
    expect(lfu).toBeCloseTo(0.66, 2);
    expect(idealHitRatio(DEFAULTS.keys, DEFAULTS.skew, DEFAULTS.capacity)).toBeCloseTo(0.694, 3);
  });

  it("skew 0.7 gives about 23% and 1.2 passes 80% under LRU", () => {
    expect(steady({ skew: 0.7 })[0]).toBeCloseTo(0.23, 2);
    expect(steady({ skew: 1.2 })[0]).toBeGreaterThan(0.8);
  });

  it("a 5 s TTL puts every policy between 51% and 53%", () => {
    for (const h of steady({ ttlS: 5 })) {
      expect(h).toBeGreaterThan(0.505);
      expect(h).toBeLessThan(0.535);
    }
  });
});

describe("when popularity shifts", () => {
  // The lab's own default stream for the first 20,000 reads, then 20,000 more with
  // every popularity rank moved to a different key (rank r becomes key r + 5,000).
  const first = zipfStream(10_000, 1, 20_000, 11);
  const second = zipfStream(10_000, 1, 20_000, 12);
  const shifted = new Int32Array(40_000);
  shifted.set(first);
  for (let i = 0; i < second.length; i++) shifted[20_000 + i] = (second[i] + 5_000) % 10_000;
  const run = (policy: Policy) => replay(policy, shifted, { capacity: 500, ttlS: 0, rate: 200 });

  it("LFU with no ageing keeps the old hot keys and falls well behind LRU", () => {
    const lfu = run("lfu").steady;
    const lru = run("lru").steady;
    expect(lru).toBeGreaterThan(0.57);
    expect(lfu).toBeLessThan(0.45);
    expect(lru - lfu).toBeGreaterThan(0.15);
  });

  it("is the reverse of a stable workload, where LFU leads", () => {
    const [lru, lfu] = ["lru", "lfu"].map((p) => runAll({ ...DEFAULTS, policy: p as Policy }).find((r) => r.policy === p)!.steady);
    expect(lfu).toBeGreaterThan(lru);
  });
});
