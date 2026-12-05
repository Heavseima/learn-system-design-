import { describe, expect, it } from "vitest";
import {
  cdf,
  fanoutQuantile,
  fit,
  hedgedCdf,
  hedgedFanoutQuantile,
  kOfNQuantile,
  normalCdf,
  normalQuantile,
  quantile,
  quantileOf,
  simulate,
  slowShare,
  type TailConfig,
} from "./model";

const config = (over: Partial<TailConfig> = {}): TailConfig => ({ p50: 10, p99: 100, n: 10, hedge: null, k: 10, seed: 1, ...over });
const near = (actual: number, expected: number, tolerance: number) => expect(Math.abs(actual / expected - 1)).toBeLessThan(tolerance);

describe("normal distribution helpers", () => {
  it("match table values", () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 7);
    expect(normalCdf(1.959963985)).toBeCloseTo(0.975, 6);
    expect(normalQuantile(0.99)).toBeCloseTo(2.326347874, 7);
    expect(normalQuantile(0.001)).toBeCloseTo(-3.090232306, 6);
  });

  it("round-trip", () => {
    for (const p of [0.001, 0.02, 0.3, 0.5, 0.9, 0.999]) expect(normalCdf(normalQuantile(p))).toBeCloseTo(p, 6);
  });
});

describe("lognormal fit", () => {
  it("passes through the median and the p99 it was given", () => {
    const dist = fit(10, 100);
    expect(quantileOf(dist, 0.5)).toBeCloseTo(10, 9);
    expect(quantileOf(dist, 0.99)).toBeCloseTo(100, 6);
    expect(cdf(dist, 100)).toBeCloseTo(0.99, 6);
  });

  it("puts p99.9 where the lognormal says: p50 times (p99/p50)^(z99.9/z99)", () => {
    expect(quantileOf(fit(10, 100), 0.999)).toBeCloseTo(10 * 10 ** (3.090232306 / 2.326347874), 4);
  });
});

describe("fan-out closed forms", () => {
  const dist = fit(10, 100);

  it("one backend is the backend itself", () => {
    expect(fanoutQuantile(dist, 1, 0.99)).toBeCloseTo(100, 6);
  });

  it("the median request of 100 calls sits at the backend's p99.3 (0.5^(1/100))", () => {
    expect(fanoutQuantile(dist, 100, 0.5)).toBeCloseTo(quantileOf(dist, 0.5 ** 0.01), 9);
    expect(fanoutQuantile(dist, 100, 0.5)).toBeGreaterThan(100);
  });

  it("slow-call share is 1 - 0.99^N", () => {
    expect(slowShare(1)).toBeCloseTo(0.01, 12);
    expect(slowShare(100)).toBeCloseTo(0.633967659, 8);
  });

  it("waiting for all n is the k = n case, and the fastest one is the minimum", () => {
    expect(kOfNQuantile(dist, 5, 5, 0.99)).toBeCloseTo(fanoutQuantile(dist, 5, 0.99), 4);
    // min of n: P(min <= t) = 1 - (1 - F)^n, so the p-quantile is F^-1(1 - (1 - p)^(1/n)).
    expect(kOfNQuantile(dist, 5, 1, 0.99)).toBeCloseTo(quantileOf(dist, 1 - 0.01 ** (1 / 5)), 4);
  });

  it("hedging never makes a call slower and pulls the request p99 in", () => {
    const d = quantileOf(dist, 0.95);
    for (const t of [5, 20, 40, 100, 300]) expect(hedgedCdf(dist, d, t)).toBeGreaterThanOrEqual(cdf(dist, t));
    expect(hedgedFanoutQuantile(dist, 10, 0.99, d)).toBeLessThan(fanoutQuantile(dist, 10, 0.99) / 2);
  });
});

describe("simulation against the closed forms", () => {
  it("single backend percentiles match the fit", () => {
    const run = simulate(config({ n: 1, k: 1 }));
    near(quantile(run.single, 0.5), 10, 0.03);
    near(quantile(run.single, 0.99), 100, 0.08);
  });

  it("request percentiles match F^-1(p^(1/N))", () => {
    const run = simulate(config());
    const dist = fit(10, 100);
    near(quantile(run.all, 0.5), fanoutQuantile(dist, 10, 0.5), 0.03);
    near(quantile(run.all, 0.99), fanoutQuantile(dist, 10, 0.99), 0.08);
  });

  it("the share of requests with a slow call matches 1 - 0.99^N", () => {
    for (const n of [5, 40]) {
      const run = simulate(config({ n, k: n }));
      expect(run.slowShare).toBeCloseTo(slowShare(n), 1);
      expect(Math.abs(run.slowShare - slowShare(n))).toBeLessThan(0.02);
    }
  });

  it("hedging at p95 sends about 5% extra calls and matches the hedged closed form", () => {
    const run = simulate(config({ hedge: "p95" }));
    const dist = fit(10, 100);
    expect(Math.abs(run.extraLoad - 0.05)).toBeLessThan(0.005);
    near(quantile(run.hedged!, 0.99), hedgedFanoutQuantile(dist, 10, 0.99, quantileOf(dist, 0.95)), 0.08);
  });

  it("waiting for the fastest k matches the order statistic", () => {
    const run = simulate(config({ k: 8 }));
    near(quantile(run.kOfN, 0.5), kOfNQuantile(fit(10, 100), 10, 8, 0.5), 0.03);
    near(quantile(run.kOfN, 0.99), kOfNQuantile(fit(10, 100), 10, 8, 0.99), 0.08);
  });

  it("is deterministic per seed", () => {
    expect(quantile(simulate(config()).all, 0.99)).toBe(quantile(simulate(config()).all, 0.99));
  });
});
