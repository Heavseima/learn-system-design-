import { describe, expect, it } from "vitest";
import { compareAll, DEFAULTS, lognormal, makeTraffic, mulberry32, percentile, simulate, weightsFor, WORKERS, type LbInputs } from "./model";

const base: LbInputs = { ...DEFAULTS };

describe("randomness", () => {
  it("is seeded and repeatable", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 10; i++) expect(a()).toBe(b());
  });

  it("is roughly uniform", () => {
    const r = mulberry32(1);
    let sum = 0;
    for (let i = 0; i < 100_000; i++) sum += r();
    expect(sum / 100_000).toBeCloseTo(0.5, 2);
  });

  it("draws lognormal service times with the requested mean and variability", () => {
    const r = mulberry32(3);
    const xs = Array.from({ length: 200_000 }, () => lognormal(r, 40, 0.5));
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
    expect(mean).toBeGreaterThan(39.5);
    expect(mean).toBeLessThan(40.5);
    expect(sd / mean).toBeGreaterThan(0.47);
    expect(sd / mean).toBeLessThan(0.53);
    expect(lognormal(r, 40, 0)).toBe(40);
  });
});

describe("percentile", () => {
  it("uses the nearest rank", () => {
    const xs = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(percentile(xs, 0.5)).toBe(50);
    expect(percentile(xs, 0.99)).toBe(99);
    expect(percentile([], 0.5)).toBe(0);
  });
});

describe("simulation invariants", () => {
  it("accounts for every request", () => {
    for (const r of compareAll({ ...base, serverDown: true })) {
      expect(r.completed + r.failed).toBe(base.requests);
      expect(r.perServer.reduce((a, s) => a + s.sent, 0)).toBe(base.requests);
    }
  });

  it("is deterministic for a seed", () => {
    expect(simulate(base).p99Ms).toBe(simulate(base).p99Ms);
  });

  it("gives exactly the service time when nobody ever queues", () => {
    // 1 req/s against 40 ms service: no request ever waits.
    const r = simulate({ ...base, arrivalRate: 1, cv: 0, slowFactor: 1, requests: 500 });
    expect(r.p50Ms).toBeCloseTo(40, 9);
    expect(r.p99Ms).toBeCloseTo(40, 9);
    expect(r.maxQueue).toBe(0);
  });

  it("never shows more requests in flight than workers", () => {
    const r = simulate(base);
    for (const f of r.frames) for (const s of f.servers) expect(s.inFlight).toBeLessThanOrEqual(WORKERS);
  });

  it("computes offered utilisation from the servers' real speeds", () => {
    // 5 servers × 4 workers / 40 ms = 500 req/s, plus the slow one at 4 / 120 ms = 33.3 req/s.
    expect(simulate(base).utilisation).toBeCloseTo(360 / (500 + 1000 / 30), 6);
  });
});

describe("round robin and a slow server, against a hand calculation", () => {
  const r = simulate({ ...base, algorithm: "round-robin" });

  it("splits requests evenly regardless of speed", () => {
    for (const s of r.perServer) expect(Math.abs(s.sent - base.requests / base.servers)).toBeLessThanOrEqual(1);
  });

  it("grows the slow server's queue at the rate the arithmetic predicts", () => {
    // It receives 360 / 6 = 60 req/s but can finish 4 / 0.120 s = 33.3 req/s.
    // Over the run (about 4000 / 360 = 11.1 s) the backlog grows by about 26.7 × 11.1 ≈ 296.
    const expected = (60 - 1000 / 30) * r.durationS;
    expect(r.perServer[0].maxQueue).toBeGreaterThan(expected * 0.8);
    expect(r.perServer[0].maxQueue).toBeLessThan(expected * 1.2);
    // The healthy servers run at 60% and barely queue.
    for (const s of r.perServer.slice(1)) expect(s.maxQueue).toBeLessThan(20);
  });
});

describe("what the adaptive algorithms fix", () => {
  const all = Object.fromEntries(compareAll(base).map((r) => [r.algorithm, r]));

  it("least connections and two choices cut p99 by an order of magnitude", () => {
    expect(all["least-connections"].p99Ms).toBeLessThan(all["round-robin"].p99Ms / 10);
    expect(all["two-choices"].p99Ms).toBeLessThan(all["round-robin"].p99Ms / 10);
    expect(all["least-connections"].perServer[0].sent).toBeLessThan(all["round-robin"].perServer[0].sent / 2);
  });

  it("weighted round robin sends the slow server its weight's share", () => {
    // Weights 1 for the slow server and 3 for the other five: 1/16 of 4000 = 250.
    expect(weightsFor(base)).toEqual([1, 3, 3, 3, 3, 3]);
    expect(all.weighted.perServer[0].sent).toBeGreaterThanOrEqual(249);
    expect(all.weighted.perServer[0].sent).toBeLessThanOrEqual(251);
  });

  it("weighted round robin with equal weights is just round robin", () => {
    const eq = simulate({ ...base, algorithm: "weighted", weightsKnowSlow: false });
    const rr = all["round-robin"];
    expect(eq.perServer.map((s) => s.sent)).toEqual(rr.perServer.map((s) => s.sent));
  });
});

describe("a dead server", () => {
  const down: LbInputs = { ...base, slowFactor: 1, serverDown: true, healthIntervalS: 2 };

  it("loses roughly its share of traffic until the health check fires (round robin)", () => {
    const r = simulate({ ...down, algorithm: "round-robin" });
    const window = r.detectedAtS! - r.downAtS!;
    // Hand check: 360 req/s × window / 6 servers.
    const expected = (360 * window) / 6;
    expect(r.sentToDead).toBeGreaterThan(expected * 0.8);
    expect(r.sentToDead).toBeLessThan(expected * 1.2);
    expect(r.detectedAtS! % 2).toBeCloseTo(0, 9);
  });

  it("is a black hole for least connections: it always looks idle", () => {
    const lc = simulate({ ...down, algorithm: "least-connections" });
    const rr = simulate({ ...down, algorithm: "round-robin" });
    expect(lc.sentToDead).toBeGreaterThan(rr.sentToDead * 3);
  });

  it("fails fewer requests with a shorter health-check interval", () => {
    const slow = simulate({ ...down, healthIntervalS: 5 });
    const fast = simulate({ ...down, healthIntervalS: 0.5 });
    expect(fast.failed).toBeLessThan(slow.failed);
  });
});

describe("traffic", () => {
  it("arrives at the requested average rate", () => {
    const { arrivals } = makeTraffic({ ...base, requests: 20_000 });
    expect(20_000 / arrivals[arrivals.length - 1]).toBeGreaterThan(350);
    expect(20_000 / arrivals[arrivals.length - 1]).toBeLessThan(370);
  });
});
