/**
 * Tail latency under fan-out, after "The Tail at Scale" (Dean and Barroso, 2013).
 *
 * One backend's latency is lognormal, fitted so its median and 99th percentile
 * match the two numbers the reader sets. A request calls N backends in parallel
 * and waits for all of them (or the fastest K). Hedging sends a duplicate of a
 * call that has not answered after a delay and takes whichever reply is first.
 *
 * Everything here is pure: closed forms for exact percentiles, and a seeded
 * simulation that the tests check against them. Times are milliseconds.
 */

export const Z = {
  p50: 0,
  p90: 1.2815515655446004,
  p95: 1.6448536269514722,
  p99: 2.3263478740408408,
  p999: 3.090232306167813,
} as const;

export type HedgeAt = "p50" | "p90" | "p95" | "p99";
export const HEDGE_QUANTILE: Record<HedgeAt, number> = { p50: 0.5, p90: 0.9, p95: 0.95, p99: 0.99 };

export interface Lognormal {
  mu: number;
  sigma: number;
}

/** Lognormal through two points: the median sets mu, the p99 sets sigma. */
export function fit(p50: number, p99: number): Lognormal {
  return { mu: Math.log(p50), sigma: Math.log(p99 / p50) / Z.p99 };
}

/** Standard normal CDF via erfc (Numerical Recipes Chebyshev fit, relative error below 1.2e-7). */
export function normalCdf(x: number): number {
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.5 * z);
  const erfc =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    );
  return x >= 0 ? 1 - erfc / 2 : erfc / 2;
}

/** Inverse standard normal CDF (Acklam's rational approximation, relative error below 1.2e-9). */
export function normalQuantile(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  if (p < lo) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - lo) {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

export const cdf = ({ mu, sigma }: Lognormal, t: number) => (t <= 0 ? 0 : sigma === 0 ? (Math.log(t) >= mu ? 1 : 0) : normalCdf((Math.log(t) - mu) / sigma));
export const quantileOf = ({ mu, sigma }: Lognormal, p: number) => Math.exp(mu + sigma * normalQuantile(p));

/** CDF of one call with a hedge sent after d ms: the first of the original and the duplicate. */
export function hedgedCdf(dist: Lognormal, d: number, t: number): number {
  const first = cdf(dist, t);
  if (t <= d) return first;
  return 1 - (1 - first) * (1 - cdf(dist, t - d));
}

function solve(f: (t: number) => number, target: number, hi: number): number {
  let lo = 0;
  let top = hi;
  while (f(top) < target) top *= 2;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + top) / 2;
    if (f(mid) < target) lo = mid;
    else top = mid;
  }
  return top;
}

/** Exact p-quantile of a request that waits for all N calls: the max of N, so F(t)^N = p. */
export const fanoutQuantile = (dist: Lognormal, n: number, p: number) => quantileOf(dist, p ** (1 / n));

/** Exact p-quantile of a request whose N calls are each hedged after d ms. */
export const hedgedFanoutQuantile = (dist: Lognormal, n: number, p: number, d: number) =>
  solve((t) => hedgedCdf(dist, d, t) ** n, p, fanoutQuantile(dist, n, p));

/** Probability that at least k of n calls have finished by time t. */
export function kOfNCdf(dist: Lognormal, n: number, k: number, t: number): number {
  const f = cdf(dist, t);
  let sum = 0;
  let coef = 1; // C(n, j), built up as j rises
  for (let j = 0; j <= n; j++) {
    if (j > 0) coef = (coef * (n - j + 1)) / j;
    if (j >= k) sum += coef * f ** j * (1 - f) ** (n - j);
  }
  return Math.min(1, sum);
}

/** Exact p-quantile of a request that returns when the fastest k of n calls have answered. */
export const kOfNQuantile = (dist: Lognormal, n: number, k: number, p: number) => solve((t) => kOfNCdf(dist, n, k, t), p, fanoutQuantile(dist, n, p));

/** Share of requests that include at least one call slower than the backend's p99: 1 - 0.99^N. */
export const slowShare = (n: number) => 1 - 0.99 ** n;

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rounded to a microsecond so the server's and the browser's Math.exp cannot disagree in the last bit. */
const round = (value: number) => Math.round(value * 1000) / 1000;

export interface Call {
  /** Latency of the original call. */
  first: number;
  /** Latency of the duplicate, counted from when it was sent; null if no hedge went out. */
  duplicate: number | null;
  /** When this call's answer arrived: the earlier of the two. */
  done: number;
}

export interface TailConfig {
  p50: number;
  p99: number;
  n: number;
  /** Hedge percentile, or null for no hedging. */
  hedge: HedgeAt | null;
  /** Wait for the fastest k of n. */
  k: number;
  seed: number;
}

/** Fill one request's original and spare-duplicate latencies. Each request has its own generator, so any one can be redrawn alone. */
function draw(dist: Lognormal, seed: number, index: number, n: number, first: Float64Array, second: Float64Array) {
  const next = rng((seed * 2654435761 + index * 40503) >>> 0);
  for (let i = 0; i < n; i++) {
    // Box-Muller: two independent normals, one for the original and one for a possible duplicate.
    const r = Math.sqrt(-2 * Math.log(1 - next()));
    const theta = 2 * Math.PI * next();
    first[i] = round(Math.exp(dist.mu + dist.sigma * r * Math.cos(theta)));
    second[i] = round(Math.exp(dist.mu + dist.sigma * r * Math.sin(theta)));
  }
}

const hedgeDelay = (dist: Lognormal, hedge: HedgeAt | null) => (hedge ? quantileOf(dist, HEDGE_QUANTILE[hedge]) : Infinity);

/** The calls one request makes, for drawing. */
export function callsFor(config: TailConfig, index: number): Call[] {
  const dist = fit(config.p50, config.p99);
  const d = hedgeDelay(dist, config.hedge);
  const first = new Float64Array(config.n);
  const second = new Float64Array(config.n);
  draw(dist, config.seed, index, config.n, first, second);
  return Array.from(first, (f, i) => {
    const duplicate = f > d ? second[i] : null;
    return { first: f, duplicate, done: duplicate === null ? f : Math.min(f, d + duplicate) };
  });
}

export interface TailRun {
  requests: number;
  /** Sorted latencies of single backend calls (the first few calls of every request). */
  single: Float64Array;
  /** Sorted request latencies waiting for all N, without hedging. */
  all: Float64Array;
  /** Sorted request latencies with hedging, if on. */
  hedged: Float64Array | null;
  /** Sorted request latencies waiting for the fastest k. */
  kOfN: Float64Array;
  /** Requests that included at least one call above the backend's p99. */
  slowShare: number;
  /** Duplicates sent per original call. */
  extraLoad: number;
  /** Index of each request, sorted by its latency in the drawn configuration, to pick one to draw. */
  order: Uint32Array;
}

/** Enough requests for a stable p99.9 while keeping the total calls bounded for smooth slider drags. */
export const requestsFor = (n: number) => Math.max(2000, Math.min(20000, Math.floor(200000 / n)));

export function simulate(config: TailConfig): TailRun {
  const { n, k } = config;
  const requests = requestsFor(n);
  // Several calls per request for the single-backend sample, so its p99.9 rests on at least 20,000 draws.
  const perRequest = Math.min(n, Math.ceil(20000 / requests));
  const single = new Float64Array(requests * perRequest);
  const all = new Float64Array(requests);
  const hedged = config.hedge ? new Float64Array(requests) : null;
  const kOfN = new Float64Array(requests);
  const drawn = new Float64Array(requests);
  const firsts = new Float64Array(n);
  const threshold = quantileOf(fit(config.p50, config.p99), 0.99);
  let slow = 0;
  let duplicates = 0;
  const dist = fit(config.p50, config.p99);
  const d = hedgeDelay(dist, config.hedge);
  const second = new Float64Array(n);
  for (let i = 0; i < requests; i++) {
    draw(dist, config.seed, i, n, firsts, second);
    let max = 0;
    let maxDone = 0;
    let anySlow = false;
    for (let j = 0; j < n; j++) {
      const f = firsts[j];
      if (f > max) max = f;
      if (f > threshold) anySlow = true;
      let done = f;
      if (f > d) {
        duplicates++;
        done = Math.min(f, d + second[j]);
      }
      if (done > maxDone) maxDone = done;
    }
    for (let j = 0; j < perRequest; j++) single[i * perRequest + j] = firsts[j];
    all[i] = max;
    if (hedged) hedged[i] = maxDone;
    kOfN[i] = k >= n ? max : firsts.sort()[k - 1];
    drawn[i] = hedged ? maxDone : max;
    if (anySlow) slow++;
  }
  const order = new Uint32Array(requests).map((_, i) => i).sort((a, b) => drawn[a] - drawn[b]);
  return {
    requests,
    single: single.sort(),
    all: all.sort(),
    hedged: hedged ? hedged.sort() : null,
    kOfN: kOfN.sort(),
    slowShare: slow / requests,
    extraLoad: config.hedge ? duplicates / (requests * n) : 0,
    order,
  };
}

/** Empirical quantile of a sorted sample (nearest rank). */
export function quantile(sorted: Float64Array, q: number): number {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))];
}
