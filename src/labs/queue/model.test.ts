import { describe, expect, it } from "vitest";
import { deadShare, erlangC, expectedAttempts, mgcWait, mmcWait, quantile, rng, serviceTime, simulate, snapshotAt, type QueueConfig } from "./model";

const config = (over: Partial<QueueConfig> = {}): QueueConfig => ({
  lambda: 5,
  consumers: 1,
  serviceMs: 100,
  cv: 1,
  capacity: 20,
  policy: "unbounded",
  failRate: 0,
  retries: 3,
  messages: 2000,
  seed: 1,
  ...over,
});

const mean = (values: number[]) => values.reduce((s, v) => s + v, 0) / values.length;

describe("closed forms", () => {
  it("Erlang C reduces to rho for one consumer", () => {
    expect(erlangC(1, 0.7, 1)).toBeCloseTo(0.7, 12);
  });

  it("M/M/1 wait is rho / (mu - lambda)", () => {
    expect(mmcWait(1, 0.5, 1)).toBeCloseTo(1, 12);
    expect(mmcWait(1, 9, 10)).toBeCloseTo(0.9, 12);
  });

  it("M/M/2 at lambda = mu = 1 waits 1/3 (hand calculation)", () => {
    // a = 1, rho = 0.5: C = (1/2 / 0.5) / (1 + 1 + 1) = 1/3; Wq = C / (2 - 1).
    expect(erlangC(2, 1, 1)).toBeCloseTo(1 / 3, 12);
    expect(mmcWait(2, 1, 1)).toBeCloseTo(1 / 3, 12);
  });

  it("wait is infinite at or above full utilisation", () => {
    expect(mmcWait(2, 2, 1)).toBe(Infinity);
  });

  it("constant service halves the M/M/1 wait (Pollaczek-Khinchine)", () => {
    expect(mgcWait(1, 0.5, 1, 0)).toBeCloseTo(0.5, 12);
  });

  it("retry arithmetic", () => {
    expect(expectedAttempts(0, 3)).toBe(1);
    expect(expectedAttempts(0.5, 2)).toBeCloseTo(1.75, 12);
    expect(deadShare(0.1, 2)).toBeCloseTo(0.001, 12);
  });
});

describe("service time distribution", () => {
  it("has the requested mean and coefficient of variation", () => {
    for (const cv of [0, 0.5, 1, 2]) {
      const next = rng(42);
      const xs = Array.from({ length: 40000 }, () => serviceTime(next, 100, cv));
      const m = mean(xs);
      const sd = Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
      expect(m).toBeGreaterThan(97);
      expect(m).toBeLessThan(103);
      expect(sd / m).toBeCloseTo(cv, 1);
    }
  });
});

describe("simulation against theory", () => {
  it("M/M/1 at rho 0.5 waits about 100 ms", () => {
    const run = simulate(config({ messages: 60000 }));
    const theory = mmcWait(1, 5, 10) * 1000;
    expect(theory).toBeCloseTo(100, 9);
    expect(Math.abs(mean(run.waits.map((w) => w.wait)) / theory - 1)).toBeLessThan(0.1);
  });

  it("M/M/3 at rho 0.7 matches Erlang C within 10%", () => {
    const run = simulate(config({ lambda: 21, consumers: 3, messages: 60000 }));
    const theory = mmcWait(3, 21, 10) * 1000;
    expect(Math.abs(mean(run.waits.map((w) => w.wait)) / theory - 1)).toBeLessThan(0.1);
  });

  it("M/D/1 matches Pollaczek-Khinchine within 10%", () => {
    const run = simulate(config({ lambda: 7, cv: 0, messages: 60000 }));
    const theory = mgcWait(1, 7, 10, 0) * 1000;
    expect(Math.abs(mean(run.waits.map((w) => w.wait)) / theory - 1)).toBeLessThan(0.1);
  });

  it("utilisation is the busy share of consumer time", () => {
    const run = simulate(config({ lambda: 8, consumers: 2, messages: 20000 }));
    let busyArea = 0;
    for (let i = 1; i < run.snapshots.length; i++) busyArea += run.snapshots[i - 1].busy * (run.snapshots[i].t - run.snapshots[i - 1].t);
    const rho = busyArea / (2 * run.snapshots[run.snapshots.length - 1].t);
    expect(rho).toBeGreaterThan(0.36);
    expect(rho).toBeLessThan(0.44);
  });
});

describe("overload policies", () => {
  const overload = { lambda: 15, serviceMs: 100 }; // rho = 1.5

  it("unbounded: every message is served and waits keep growing", () => {
    const run = simulate(config(overload));
    expect(run.completed).toBe(run.offered);
    const early = mean(run.waits.slice(0, 200).map((w) => w.wait));
    const late = mean(run.waits.slice(-200).map((w) => w.wait));
    expect(late).toBeGreaterThan(early * 10);
  });

  it("drop newest: the queue never exceeds its bound and the excess is shed", () => {
    const run = simulate(config({ ...overload, policy: "drop", capacity: 10 }));
    expect(run.maxQueued).toBeLessThanOrEqual(10);
    expect(run.dropped).toBeGreaterThan(400);
    expect(run.completed + run.dropped).toBe(run.offered);
    // A bounded queue bounds the wait: at most 10 ahead, each about 100 ms.
    expect(quantile(run.waits.map((w) => w.wait).sort((a, b) => a - b), 0.99)).toBeLessThan(2500);
  });

  it("backpressure: nothing dropped, the producer is blocked instead", () => {
    const run = simulate(config({ ...overload, policy: "backpressure", capacity: 10 }));
    expect(run.dropped).toBe(0);
    expect(run.completed).toBe(2000);
    expect(run.maxQueued).toBeLessThanOrEqual(10);
    expect(run.blockedShare).toBeGreaterThan(0.2);
  });
});

describe("failures and retries", () => {
  it("dead-letters about f^(r+1) of messages and costs the expected attempts", () => {
    const run = simulate(config({ failRate: 0.3, retries: 1, messages: 30000, lambda: 2 }));
    expect(run.completed + run.dead).toBe(run.offered);
    expect(run.dead / run.offered).toBeCloseTo(deadShare(0.3, 1), 2);
    expect(run.attempts / run.offered).toBeCloseTo(expectedAttempts(0.3, 1), 1);
  });
});

describe("bookkeeping", () => {
  it("is deterministic per seed", () => {
    expect(simulate(config({ messages: 300 }))).toEqual(simulate(config({ messages: 300 })));
  });

  it("finds the snapshot in force at a time", () => {
    const run = simulate(config({ messages: 50 }));
    const s = run.snapshots[10];
    expect(snapshotAt(run.snapshots, s.t + 1e-9).t).toBe(s.t);
    expect(snapshotAt(run.snapshots, -1)).toBe(run.snapshots[0]);
  });
});
