import { describe, expect, it } from "vitest";
import { cacheFactor, cost, DAYS_PER_MONTH, dollars, latency, NO_LEVERS, only, PRESETS, savings, type Levers, type Workload } from "./model";

// Hand-checkable workload: 5,200 input tokens and 400 output tokens on a $2 / $10 per million model.
const workload: Workload = {
  requestsPerDay: 100_000,
  tokens: { prefix: 2000, context: 3000, input: 200, output: 400 },
  main: PRESETS.mid.spec,
  routed: PRESETS.small.spec,
};

const levers: Levers = {
  ...NO_LEVERS,
  promptCache: true,
  cacheHit: 0.8,
  batchShare: 0.3,
  routedShare: 0.4,
  outputCap: 300,
  semanticHit: 0.1,
};

describe("baseline cost", () => {
  const base = cost(workload, NO_LEVERS);

  it("prices one request as input tokens × input price plus output tokens × output price", () => {
    // 5,200 × $2/M = $0.0104; 400 × $10/M = $0.004.
    expect(base.perRequest).toBeCloseTo(0.0144, 12);
    expect(base.breakdown.prefix).toBeCloseTo(0.004, 12);
    expect(base.breakdown.context).toBeCloseTo(0.006, 12);
    expect(base.breakdown.input).toBeCloseTo(0.0004, 12);
    expect(base.breakdown.output).toBeCloseTo(0.004, 12);
  });

  it("scales to a day and a 30.44-day month", () => {
    expect(base.perDay).toBeCloseTo(1440, 9);
    expect(base.perMonth).toBeCloseTo(1440 * 30.4375, 6);
    expect(DAYS_PER_MONTH).toBeCloseTo(30.4375, 12);
  });
});

describe("each lever alone", () => {
  const s = savings(workload, levers);

  it("prompt cache: prefix pays h·read + (1 − h)·write", () => {
    expect(cacheFactor(only("promptCache", levers))).toBeCloseTo(0.8 * 0.1 + 0.2 * 1.25, 12);
    // Prefix goes from $0.004 to $0.00132 a request: $268 a day.
    expect(s.alone.promptCache).toBeCloseTo(268, 9);
  });

  it("prompt cache with no hits costs more than no cache, because every miss pays the write premium", () => {
    const cold = savings(workload, { ...levers, cacheHit: 0 });
    // 2,000 × $2/M × 0.25 premium = $0.001 a request, $100 a day.
    expect(cold.alone.promptCache).toBeCloseTo(-100, 9);
  });

  it("batch: discount × share on everything", () => {
    expect(s.alone.batch).toBeCloseTo(1440 * 0.3 * 0.5, 9);
  });

  it("routing: blends the two models' prices", () => {
    // Small model call: 5,200 × $0.2/M + 400 × $1/M = $0.00144.
    expect(s.alone.routing).toBeCloseTo((0.0144 - (0.6 * 0.0144 + 0.4 * 0.00144)) * 100_000, 9);
  });

  it("output cap: bills at most the cap", () => {
    expect(s.alone.outputCap).toBeCloseTo(100, 9);
    expect(cost(workload, { ...NO_LEVERS, outputCap: 1000 }).perDay).toBeCloseTo(1440, 9);
  });

  it("semantic cache: removes the share of calls it answers", () => {
    expect(s.alone.semanticCache).toBeCloseTo(144, 9);
  });
});

describe("levers combined", () => {
  it("saves less than the sum of the parts, because each lever shrinks what the next can save", () => {
    const s = savings(workload, levers);
    const sumAlone = Object.values(s.alone).reduce((a, b) => a + b, 0);
    expect(s.together).toBeLessThan(sumAlone);
    expect(s.together).toBeGreaterThan(Math.max(...Object.values(s.alone)));
  });

  it("matches a hand calculation", () => {
    const batch = 1 - 0.3 * 0.5;
    const call = (inP: number, outP: number) => (2000 * 0.33 * inP + 3200 * inP + 300 * outP) / 1e6 * batch;
    const expected = 0.9 * (0.6 * call(2, 10) + 0.4 * call(0.2, 1));
    expect(cost(workload, levers).perRequest).toBeCloseTo(expected, 12);
  });
});

describe("latency", () => {
  it("is time to first token plus output over speed; streaming moves only the first token", () => {
    const l = latency(PRESETS.mid.spec, 400);
    expect(l.complete).toBeCloseTo(0.6 + 400 / 80, 12);
    expect(l.firstToken).toBeCloseTo(0.6, 12);
  });

  it("finishes the large preset's 1,500 token answer at 38.7 s whether streamed or not (hand calculation)", () => {
    // 1.2 s to the first token, then 1,500 tokens at 40 tok/s is 37.5 s more.
    const l = latency(PRESETS.large.spec, 1500);
    expect(l.firstToken).toBeCloseTo(1.2, 12);
    expect(l.complete).toBeCloseTo(38.7, 12);
  });
});

describe("formatting", () => {
  it("formats dollars at every scale", () => {
    expect(dollars(0.0144)).toBe("$0.0144");
    expect(dollars(0.00732)).toBe("$0.00732");
    expect(dollars(0.0049)).toBe("$0.0049");
    expect(dollars(1440)).toBe("$1,440");
    expect(dollars(-50)).toBe("−$50.00");
    expect(dollars(2_500_000)).toBe("$2.50M");
  });
});
