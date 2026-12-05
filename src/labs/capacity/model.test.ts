import { describe, expect, it } from "vitest";
import { bits, bytes, bytesText, count, estimate, group, PRESETS, workedSteps, type CapacityInputs } from "./model";

const shortener = PRESETS.find((p) => p.id === "shortener")!.inputs;

describe("estimate, checked against a hand calculation (URL shortener preset)", () => {
  // 20M users × 5 = 100M req/day. 100M / 86,400 = 1,157.4 req/s. × 3 = 3,472.2 req/s at peak.
  // Writes are 1%: 1M/day × 500 B = 500 MB/day, × 365 = 182.5 GB/yr, × 5 × 3 = 2.7375 TB.
  // Bandwidth: 3,472.2 × 500 × 8 = 13.9 Mbps each way.
  // Servers: 3,472.2 / (2,000 × 0.6) = 2.89, so 3.
  // Cache: 99M reads × 0.2 × 500 B = 9.9 GB.
  const r = estimate(shortener);

  it("gets the request rates", () => {
    expect(r.requestsPerDay).toBe(100_000_000);
    expect(r.avgRps).toBeCloseTo(1157.407, 2);
    expect(r.peakRps).toBeCloseTo(3472.222, 2);
    expect(r.peakReadRps).toBeCloseTo(3437.5, 2);
    expect(r.peakWriteRps).toBeCloseTo(34.722, 2);
  });

  it("gets the storage", () => {
    expect(r.writesPerDay).toBeCloseTo(1_000_000, 3);
    expect(r.storagePerDay).toBeCloseTo(500e6, 0);
    expect(r.storagePerYear).toBeCloseTo(182.5e9, -3);
    expect(r.storageTotal).toBeCloseTo(2.7375e12, -6);
  });

  it("gets bandwidth, servers and cache", () => {
    expect(r.inboundBps).toBeCloseTo(13_888_889, 0);
    expect(r.outboundBps).toBeCloseTo(13_888_889, 0);
    expect(r.servers).toBe(3);
    expect(r.peakUtilisation).toBeCloseTo(3472.222 / 6000, 4);
    expect(r.cacheBytes).toBeCloseTo(9.9e9, -3);
  });
});

describe("invariants", () => {
  const base: CapacityInputs = { ...shortener };

  it("reads plus writes equal the total at every scale", () => {
    for (const readShare of [0, 0.3, 0.5, 0.95, 1]) {
      const r = estimate({ ...base, readShare });
      expect(r.peakReadRps + r.peakWriteRps).toBeCloseTo(r.peakRps, 6);
      expect(r.avgReadRps + r.avgWriteRps).toBeCloseTo(r.avgRps, 6);
      expect(r.readsPerDay + r.writesPerDay).toBeCloseTo(r.requestsPerDay, 3);
    }
  });

  it("scales linearly with users", () => {
    const one = estimate(base);
    const two = estimate({ ...base, dau: base.dau * 2 });
    expect(two.peakRps).toBeCloseTo(one.peakRps * 2, 6);
    expect(two.storageTotal).toBeCloseTo(one.storageTotal * 2, -3);
    expect(two.cacheBytes).toBeCloseTo(one.cacheBytes * 2, -3);
  });

  it("never runs a server above the target utilisation at peak", () => {
    for (const u of [0.3, 0.5, 0.6, 0.8, 1]) {
      const r = estimate({ ...base, targetUtilisation: u });
      expect(r.peakUtilisation).toBeLessThanOrEqual(u + 1e-9);
      // and one fewer server would exceed it
      if (r.servers > 1) expect(r.peakRps / ((r.servers - 1) * base.rpsPerServer)).toBeGreaterThan(u);
    }
  });

  it("does not round an exact fit up through float noise", () => {
    // 86,400 users × 10 req = 10 req/s average, × 3 = 30 req/s; 10 req/s per server at 100% is exactly 3.
    const r = estimate({ ...base, dau: 86_400, requestsPerUser: 10, peakRatio: 3, rpsPerServer: 10, targetUtilisation: 1 });
    expect(r.servers).toBe(3);
  });

  it("needs no servers and no storage with no traffic", () => {
    const r = estimate({ ...base, dau: 0 });
    expect(r.servers).toBe(0);
    expect(r.storageTotal).toBe(0);
  });
});

describe("formatting", () => {
  it("groups thousands without a locale", () => {
    expect(group(1234567.8)).toBe("1,234,568");
    expect(group(86400)).toBe("86,400");
    expect(group(1157.407, 1)).toBe("1,157.4");
    expect(group(-1000)).toBe("-1,000");
  });

  it("uses decimal byte and bit units", () => {
    expect(bytes(500e6)).toEqual({ text: "500", unit: "MB" });
    expect(bytes(2.7375e12).unit).toBe("TB");
    expect(bytes(2.7375e12).text).toMatch(/^2\.73[78]$/);
    expect(bytesText(182.5e9)).toBe("182.5 GB");
    expect(bits(13_888_889)).toEqual({ text: "13.89", unit: "Mbps" });
    expect(bits(0)).toEqual({ text: "0", unit: "bps" });
    expect(count(100_000_000)).toBe("100M");
    expect(count(1500)).toBe("1.5K");
  });
});

describe("worked steps", () => {
  it("shows the conversion and the substituted numbers in order", () => {
    const steps = workedSteps(shortener, estimate(shortener));
    expect(steps[0].working).toBe("20,000,000 × 5");
    expect(steps[1].formula).toContain("86,400");
    expect(steps[1].result).toBe("1,157 req/s");
    expect(steps.find((s) => s.id === "servers")!.result).toBe("3 servers");
    expect(steps.find((s) => s.id === "store-total")!.result).toMatch(/^2\.73[78] TB$/);
    expect(steps.find((s) => s.id === "cache")!.result).toBe("9.9 GB");
    expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length);
  });
});
