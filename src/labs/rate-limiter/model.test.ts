import { describe, expect, it } from "vitest";
import { maxInInterval, simulate, stateSize, tokenBucketWorstCase, traffic, type Algorithm, type LimiterConfig } from "./model";

const config: LimiterConfig = { limit: 10, windowMs: 1000, burst: 10 };
const all: Algorithm[] = ["token-bucket", "leaky-bucket", "fixed-window", "sliding-log", "sliding-counter"];

describe("traffic", () => {
  it("is deterministic for a seed and differs between seeds", () => {
    expect(traffic("random", 10, 1000, 7)).toEqual(traffic("random", 10, 1000, 7));
    expect(traffic("random", 10, 1000, 7)).not.toEqual(traffic("random", 10, 1000, 8));
  });

  it("steady traffic offers one and a half times the limit per window", () => {
    expect(traffic("steady", 10, 1000)).toHaveLength(60);
  });

  it("the boundary pattern puts a full limit on each side of the 2 s boundary", () => {
    const times = traffic("boundary", 10, 1000);
    expect(times.filter((t) => t < 2000 && t >= 1900)).toHaveLength(10);
    expect(times.filter((t) => t >= 2000 && t < 2100)).toHaveLength(10);
  });
});

describe("maxInInterval", () => {
  it("counts a half-open interval", () => {
    expect(maxInInterval([0, 500, 999, 1000, 1001], 1000).count).toBe(4);
    expect(maxInInterval([0, 1000, 2000], 1000).count).toBe(1);
    expect(maxInInterval([], 1000).count).toBe(0);
  });
});

describe("fixed window counter", () => {
  it("admits twice the limit across a window boundary", () => {
    const run = simulate("fixed-window", config, traffic("boundary", 10, 1000));
    expect(run.allowed).toBe(20);
    expect(run.maxInWindow.count).toBe(20);
  });

  it("admits exactly the limit in every aligned window under steady overload", () => {
    const run = simulate("fixed-window", config, traffic("steady", 10, 1000));
    for (let w = 0; w < 4; w++) {
      const inWindow = run.decisions.filter((d) => d.allowed && d.at >= w * 1000 && d.at < (w + 1) * 1000);
      expect(inWindow).toHaveLength(10);
    }
  });
});

describe("sliding window log", () => {
  it("never admits more than the limit in any window, whatever the traffic", () => {
    for (const pattern of ["steady", "burst", "boundary", "random"] as const) {
      for (const seed of [1, 2, 3]) {
        const run = simulate("sliding-log", config, traffic(pattern, 10, 1000, seed));
        expect(run.maxInWindow.count).toBeLessThanOrEqual(10);
      }
    }
  });

  it("stores one timestamp per allowed request, the counter stores three values", () => {
    expect(stateSize("sliding-log", 1000).bytes).toBe(8000);
    expect(stateSize("sliding-counter", 1000).bytes).toBe(24);
  });
});

describe("sliding window counter", () => {
  it("weights the previous window by its overlap (hand calculation)", () => {
    // 10 requests fill window 0. At 1500 ms half of window 0 still overlaps,
    // so the estimate starts at 5 and 5 more are admitted: 5 + 4 < 10, 5 + 5 is not.
    const arrivals = [...Array.from({ length: 10 }, (_, i) => i * 10), ...Array.from({ length: 10 }, () => 1500)];
    const run = simulate("sliding-counter", config, arrivals);
    expect(run.decisions.slice(0, 10).every((d) => d.allowed)).toBe(true);
    expect(run.decisions.slice(10).filter((d) => d.allowed)).toHaveLength(5);
  });

  it("blocks almost all of the second half of a boundary burst", () => {
    const run = simulate("sliding-counter", config, traffic("boundary", 10, 1000));
    expect(run.allowed).toBeLessThanOrEqual(11);
  });
});

describe("token bucket", () => {
  it("lets a burst of the bucket's size straight through", () => {
    const arrivals = Array.from({ length: 15 }, (_, i) => 100 + i * 0.001);
    const run = simulate("token-bucket", config, arrivals);
    expect(run.allowed).toBe(10);
    expect(run.decisions.filter((d) => d.allowed).every((d) => d.passAt === d.at)).toBe(true);
  });

  it("never exceeds capacity plus one window of refill in any window", () => {
    for (const burst of [1, 5, 20]) {
      const c = { ...config, burst };
      for (const pattern of ["steady", "burst", "boundary", "random"] as const) {
        const run = simulate("token-bucket", c, traffic(pattern, 10, 1000, 4));
        expect(run.maxInWindow.count).toBeLessThanOrEqual(tokenBucketWorstCase(c));
      }
    }
  });

  it("admits the long-run rate under steady overload (hand calculation)", () => {
    // 4 s at 10 per second plus a full bucket of 10 at the start: at most 50.
    const run = simulate("token-bucket", config, traffic("steady", 10, 1000));
    expect(run.allowed).toBeLessThanOrEqual(50);
    expect(run.allowed).toBeGreaterThanOrEqual(48);
  });
});

describe("leaky bucket", () => {
  it("smooths a burst: departures are at least window / limit apart", () => {
    const run = simulate("leaky-bucket", config, traffic("burst", 10, 1000));
    const out = run.decisions.filter((d) => d.allowed).map((d) => d.passAt).sort((a, b) => a - b);
    for (let i = 1; i < out.length; i++) expect(out[i] - out[i - 1]).toBeGreaterThanOrEqual(100 - 1e-6);
    expect(run.maxInWindow.count).toBeLessThanOrEqual(10);
    expect(run.maxDelay).toBeGreaterThan(0);
  });

  it("rejects once the queue holds `burst` requests", () => {
    const arrivals = Array.from({ length: 20 }, (_, i) => i * 0.001);
    const run = simulate("leaky-bucket", { ...config, burst: 5 }, arrivals);
    // The first leaves at once; five more wait in the queue.
    expect(run.allowed).toBe(6);
  });
});

describe("which limiters can go over the limit in a window (the comparison in the notes)", () => {
  const patterns = ["steady", "burst", "boundary", "random"] as const;
  const worst = (algorithm: Algorithm, c: LimiterConfig) => {
    let most = 0;
    for (const pattern of patterns) {
      for (const seed of [1, 2, 3, 4, 5]) most = Math.max(most, simulate(algorithm, c, traffic(pattern, c.limit, c.windowMs, seed)).maxInWindow.count);
    }
    return most;
  };

  it("the leaky bucket queue never does, at any capacity", () => {
    for (const limit of [2, 10, 30]) {
      for (const burst of [1, 10, 60]) expect(worst("leaky-bucket", { limit, windowMs: 1000, burst })).toBeLessThanOrEqual(limit);
    }
  });

  it("the sliding window counter can, by up to about half the limit, when the previous window was uneven", () => {
    const most = worst("sliding-counter", config);
    expect(most).toBeGreaterThan(10);
    expect(most).toBeLessThanOrEqual(15);
  });

  it("the fixed window reaches twice the limit and the token bucket goes over by design", () => {
    expect(worst("fixed-window", config)).toBe(20);
    expect(worst("token-bucket", config)).toBeGreaterThan(10);
  });

  it("token bucket on Burst traffic: 15 at capacity 10, 25 at capacity 30", () => {
    expect(simulate("token-bucket", config, traffic("burst", 10, 1000)).maxInWindow.count).toBe(15);
    expect(simulate("token-bucket", { ...config, burst: 30 }, traffic("burst", 10, 1000)).maxInWindow.count).toBe(25);
  });
});

describe("every limiter", () => {
  it("accounts for every request exactly once", () => {
    const arrivals = traffic("random", 10, 1000, 9);
    for (const algorithm of all) {
      const run = simulate(algorithm, config, arrivals);
      expect(run.allowed + run.rejected).toBe(arrivals.length);
      expect(run.decisions.every((d) => d.passAt >= d.at)).toBe(true);
    }
  });
});
