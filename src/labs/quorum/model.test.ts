import { describe, expect, it } from "vitest";
import { atLeast, choose, latency, meanKthFastest, overlaps, rng, staleRate, trial, type QuorumConfig, type ReplicaStatus } from "./model";

const base = (n: number, r: number, w: number, statuses?: ReplicaStatus[]): QuorumConfig => ({
  n,
  r,
  w,
  statuses: statuses ?? Array.from({ length: n }, () => "up"),
  medianMs: 10,
  spread: 0.5,
  lagMs: 100,
  readDelayMs: 0,
});

describe("binomial availability", () => {
  it("matches hand calculations", () => {
    expect(choose(5, 2)).toBe(10);
    expect(choose(7, 0)).toBe(1);
    // N = 3, majority: 3 p^2 (1 - p) + p^3 at p = 0.9 is 0.243 + 0.729.
    expect(atLeast(3, 2, 0.9)).toBeCloseTo(0.972, 10);
    // W = N needs every replica: p^N.
    expect(atLeast(5, 5, 0.99)).toBeCloseTo(0.99 ** 5, 12);
    // One of N: 1 - (1 - p)^N.
    expect(atLeast(5, 1, 0.99)).toBeCloseTo(1 - 0.01 ** 5, 12);
    expect(atLeast(5, 0, 0.5)).toBeCloseTo(1, 12);
  });
});

describe("quorum overlap", () => {
  it("R + W > N is the overlap condition", () => {
    expect(overlaps(3, 2, 2)).toBe(true);
    expect(overlaps(3, 1, 2)).toBe(false);
    expect(overlaps(5, 1, 5)).toBe(true);
  });

  it("never returns stale data when R + W > N, whatever is down or partitioned", () => {
    const states: ReplicaStatus[] = ["up", "down", "partitioned"];
    const next = rng(3);
    for (let i = 0; i < 400; i++) {
      const n = [3, 5, 7][i % 3];
      const w = 1 + Math.floor(next() * n);
      const r = n - w + 1 + Math.floor(next() * w);
      const statuses = Array.from({ length: n }, () => states[Math.floor(next() * 3)]);
      const t = trial({ ...base(n, r, w, statuses), lagMs: next() * 300, spread: next() }, i);
      expect(t.stale).toBe(false);
    }
  });

  it("R + W <= N can return stale data once a replica misses the write", () => {
    const sloppy = base(3, 1, 1, ["up", "up", "partitioned"]);
    expect(staleRate(sloppy).stale).toBeGreaterThan(0.2);
  });

  it("a sloppy configuration looks fine with every replica up and no lag", () => {
    const sloppy = { ...base(3, 1, 1), lagMs: 0, readDelayMs: 1000 };
    expect(staleRate(sloppy).stale).toBe(0);
  });
});

describe("a single trial", () => {
  it("fails a write that cannot collect W acknowledgements", () => {
    const t = trial(base(5, 1, 5, ["up", "up", "up", "up", "down"]), 1);
    expect(t.acks).toBe(4);
    expect(t.writeOk).toBe(false);
  });

  it("returns the write at the W-th fastest acknowledgement", () => {
    const t = trial(base(5, 3, 3), 2);
    const acks = t.replicas.map((rep) => rep.appliedAt ?? Infinity).sort((a, b) => a - b);
    expect(t.writeDoneAt).toBeCloseTo(acks[2], 10);
    expect(t.replicas.filter((rep) => rep.inWriteQuorum)).toHaveLength(3);
  });

  it("returns the read at the R-th fastest reply", () => {
    const t = trial(base(5, 2, 3), 4);
    const replies = t.replicas.map((rep) => rep.repliedAt ?? Infinity).sort((a, b) => a - b);
    expect(t.readDoneAt).toBeCloseTo(replies[1], 10);
  });

  it("is deterministic per seed", () => {
    expect(trial(base(5, 2, 2), 9)).toEqual(trial(base(5, 2, 2), 9));
  });
});

describe("latency of waiting for the k-th fastest", () => {
  it("equals the median for every k when there is no spread", () => {
    for (const m of meanKthFastest(5, 10, 0, 50)) expect(m).toBeCloseTo(10, 10);
  });

  it("grows with k", () => {
    const means = meanKthFastest(7, 10, 0.6);
    for (let k = 1; k < 7; k++) expect(means[k]).toBeGreaterThan(means[k - 1]);
  });

  it("the slowest of n is below the median with probability 0.5^n (closed form)", () => {
    const next = rng(5);
    const trials = 20000;
    let below = 0;
    for (let t = 0; t < trials; t++) {
      let max = 0;
      for (let i = 0; i < 3; i++) max = Math.max(max, latency(next, 10, 0.5));
      if (max <= 10) below++;
    }
    expect(below / trials).toBeCloseTo(0.125, 2);
  });
});

describe("what overlap does not cover", () => {
  it("a failed write is left on the replicas it reached, and later reads may or may not see it", () => {
    // N 5, R 3, W 3, replicas 3 to 5 cut off: only two replicas take the write, so it fails.
    const config = base(5, 3, 3, ["up", "up", "partitioned", "partitioned", "partitioned"]);
    const runs = Array.from({ length: 100 }, (_, i) => trial(config, i + 1));
    for (const t of runs) {
      expect(t.writeOk).toBe(false);
      expect(t.replicas.filter((rep) => rep.appliedAt !== null)).toHaveLength(2);
      expect(t.readOk).toBe(true);
    }
    const versions = new Set(runs.map((t) => t.readVersion));
    expect(versions).toEqual(new Set([1, 2]));
    // Not counted as stale: the stale figure only covers writes that succeeded.
    expect(runs.some((t) => t.stale)).toBe(false);
  });
});
