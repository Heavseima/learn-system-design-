import { describe, expect, it } from "vitest";
import {
  alertTable,
  componentAvailability,
  durationText,
  errorBudget,
  evaluateChain,
  formatDuration,
  formatPercent,
  nines,
  parallel,
  series,
  type Component,
} from "./model";

const c = (availability: number, replicas = 1, failover: number | null = null, name = "x"): Component => ({ id: name, name, availability, replicas, failover });

describe("composition", () => {
  it("multiplies availabilities in series", () => {
    expect(series([0.999, 0.999])).toBeCloseTo(0.998001, 9);
    expect(series([0.99, 0.999, 0.9999])).toBeCloseTo(0.99 * 0.999 * 0.9999, 12);
    expect(series([])).toBe(1);
  });

  it("uses 1 - (1 - a)^n in parallel", () => {
    expect(parallel(0.99, 1)).toBeCloseTo(0.99, 12);
    expect(parallel(0.99, 2)).toBeCloseTo(0.9999, 12);
    expect(parallel(0.99, 3)).toBeCloseTo(0.999999, 12);
    expect(parallel(0.9, 2)).toBeCloseTo(0.99, 12);
  });

  it("puts a failover element in series with the stack only when there are replicas", () => {
    expect(componentAvailability(c(0.99, 2, 0.9999))).toBeCloseTo(0.9999 * 0.9999, 12);
    expect(componentAvailability(c(0.99, 1, 0.9999))).toBeCloseTo(0.99, 12);
    // Failover caps what redundancy can buy: two 99.9% replicas behind a 99.9% switch.
    expect(componentAvailability(c(0.999, 2, 0.999))).toBeCloseTo(0.999999 * 0.999, 12);
  });

  it("evaluates a chain and finds the weakest block", () => {
    const result = evaluateChain([c(0.9999, 1, null, "lb"), c(0.999, 2, null, "api"), c(0.995, 1, null, "db")]);
    expect(result.composite).toBeCloseTo(0.9999 * 0.999999 * 0.995, 12);
    expect(result.weakest).toBe(2);
  });

  it("attributes downtime as what fixing each block would remove", () => {
    const result = evaluateChain([c(0.999), c(0.99)]);
    const year = 365.25 * 86_400;
    // Without the 99% block the chain is 99.9%; with it, 98.901%.
    expect(result.attributable[1]).toBeCloseTo((0.999 - 0.98901) * year, 3);
    expect(result.attributable[0]).toBeCloseTo((0.99 - 0.98901) * year, 3);
  });

  it("handles an empty chain", () => {
    const result = evaluateChain([]);
    expect(result.composite).toBe(1);
    expect(result.weakest).toBe(-1);
    expect(result.nines).toBe(Infinity);
  });
});

describe("downtime against hand calculations", () => {
  const three = evaluateChain([c(0.999)]);

  it("99.9% is about 8.77 hours a year", () => {
    expect(three.downtime.year / 3600).toBeCloseTo(8.766, 3);
  });

  it("99.9% is about 43.8 minutes in a 30.44-day month", () => {
    expect(three.downtime.month / 60).toBeCloseTo(43.83, 2);
  });

  it("99.9% is about 10.1 minutes a week and 1.44 minutes a day", () => {
    expect(three.downtime.week / 60).toBeCloseTo(10.08, 2);
    expect(three.downtime.day / 60).toBeCloseTo(1.44, 2);
  });

  it("99.99% is about 52.6 minutes a year", () => {
    expect(evaluateChain([c(0.9999)]).downtime.year / 60).toBeCloseTo(52.6, 1);
  });

  it("counts nines", () => {
    expect(nines(0.999)).toBeCloseTo(3, 9);
    expect(nines(0.9995)).toBeCloseTo(3.301, 3);
  });
});

describe("error budget", () => {
  it("allows 43.2 bad minutes in 30 days at 99.9%", () => {
    const b = errorBudget({ slo: 0.999, windowDays: 30, requestsPerSecond: 100, errorRate: 0, spent: 0 });
    expect(b.allowedBadMinutes).toBeCloseTo(43.2, 9);
    expect(b.totalRequests).toBe(259_200_000);
    expect(b.allowedBadRequests).toBeCloseTo(259_200, 6);
    expect(b.burnRate).toBe(0);
    expect(b.exhaustFullSeconds).toBe(Infinity);
  });

  it("allows 40.32 bad minutes in 28 days at 99.9%", () => {
    expect(errorBudget({ slo: 0.999, windowDays: 28, requestsPerSecond: 1, errorRate: 0, spent: 0 }).allowedBadMinutes).toBeCloseTo(40.32, 9);
  });

  it("computes burn rate and time to exhaustion", () => {
    // 1% errors against a 99.9% SLO burns ten times too fast: a 30-day budget lasts 3 days.
    const b = errorBudget({ slo: 0.999, windowDays: 30, requestsPerSecond: 1, errorRate: 0.01, spent: 0.5 });
    expect(b.burnRate).toBeCloseTo(10, 9);
    expect(b.exhaustFullSeconds / 86_400).toBeCloseTo(3, 9);
    expect(b.exhaustRemainingSeconds / 86_400).toBeCloseTo(1.5, 9);
  });

  it("reproduces the SRE Workbook budget-consumed column for a 30-day window", () => {
    const rows = alertTable(0.999, 30, 0);
    expect(rows.map((r) => r.burnRate)).toEqual([14.4, 6, 1]);
    expect(rows[0].budgetConsumed).toBeCloseTo(0.02, 9);
    expect(rows[1].budgetConsumed).toBeCloseTo(0.05, 9);
    expect(rows[2].budgetConsumed).toBeCloseTo(0.1, 9);
    expect(rows[0].errorRateThreshold).toBeCloseTo(0.0144, 9);
    expect(rows.every((r) => !r.fires && r.detectionSeconds === null)).toBe(true);
  });

  it("fires the alerts the current burn exceeds, with detection time long × threshold / burn", () => {
    const rows = alertTable(0.999, 30, 28.8);
    expect(rows.map((r) => r.fires)).toEqual([true, true, true]);
    // 1 hour window, threshold 14.4, burning at 28.8: crosses after 30 minutes.
    expect(rows[0].detectionSeconds).toBeCloseTo(1800, 9);
    const slow = alertTable(0.999, 30, 2);
    expect(slow.map((r) => r.fires)).toEqual([false, false, true]);
    expect(slow[2].detectionSeconds).toBeCloseTo(36 * 3600, 9);
  });
});

describe("formatting", () => {
  it("picks a readable unit", () => {
    expect(formatDuration(8.766 * 3600)).toEqual({ value: "8.77", unit: "h" });
    expect(formatDuration(43.83 * 60)).toEqual({ value: "43.8", unit: "min" });
    expect(formatDuration(3 * 86_400)).toEqual({ value: "3.00", unit: "days" });
    expect(formatDuration(0.5)).toEqual({ value: "500", unit: "ms" });
    expect(durationText(Infinity)).toBe("never");
  });

  it("shows enough digits to tell the nines apart", () => {
    expect(formatPercent(0.999)).toBe("99.9");
    expect(formatPercent(0.9995)).toBe("99.95");
    expect(formatPercent(0.99999)).toBe("99.999");
    expect(formatPercent(0.99)).toBe("99");
    expect(formatPercent(0.98901)).toBe("98.9");
  });
});
