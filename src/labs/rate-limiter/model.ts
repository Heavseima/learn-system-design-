/**
 * Rate limiter simulation. Pure and deterministic: the same inputs always give
 * the same decisions, so the page renders identically on server and client.
 *
 * Time is in milliseconds. A limiter is configured as "limit requests per
 * window"; the two bucket limiters read that as a rate (limit / window) plus a
 * burst capacity.
 */

export type Algorithm = "token-bucket" | "leaky-bucket" | "fixed-window" | "sliding-log" | "sliding-counter";
export type Pattern = "steady" | "burst" | "boundary" | "random";

export const ALGORITHMS: { value: Algorithm; label: string }[] = [
  { value: "token-bucket", label: "Token bucket" },
  { value: "leaky-bucket", label: "Leaky bucket" },
  { value: "fixed-window", label: "Fixed window counter" },
  { value: "sliding-log", label: "Sliding window log" },
  { value: "sliding-counter", label: "Sliding window counter" },
];

export interface LimiterConfig {
  /** Requests allowed per window. */
  limit: number;
  /** Window length in ms. */
  windowMs: number;
  /** Bucket capacity (tokens, or queue slots for the leaky bucket). */
  burst: number;
}

export interface Decision {
  /** Arrival time, ms. */
  at: number;
  allowed: boolean;
  /** When the request reaches the backend. Equals `at` except for the leaky bucket, which queues. */
  passAt: number;
}

export interface LevelPoint {
  t: number;
  level: number;
}

export interface RunResult {
  decisions: Decision[];
  /** Bucket level, queue length or window counter over time. */
  levels: LevelPoint[];
  allowed: number;
  rejected: number;
  /** Most requests reaching the backend in any interval one window long, and where that interval starts. */
  maxInWindow: { count: number; start: number };
  /** Longest time an accepted request waited in the leaky bucket's queue, ms. */
  maxDelay: number;
}

/** mulberry32: a small seeded PRNG so "random" traffic is reproducible. */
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

/** The simulated span is four windows, so window boundaries sit at 1W, 2W and 3W. */
export const WINDOWS = 4;

/** Arrival times in ms, sorted. */
export function traffic(pattern: Pattern, limit: number, windowMs: number, seed = 1): number[] {
  const horizon = WINDOWS * windowMs;
  const times: number[] = [];
  if (pattern === "steady") {
    // One and a half times the allowed rate, evenly spaced, so every limiter has to say no.
    const gap = windowMs / (limit * 1.5);
    for (let t = gap / 2; t < horizon; t += gap) times.push(t);
  } else if (pattern === "burst") {
    // Light background at half the allowed rate, then twice the limit inside a tenth of a window.
    const gap = windowMs / (limit * 0.5);
    for (let t = gap / 2; t < horizon; t += gap) times.push(t);
    const start = 1.45 * windowMs;
    const n = limit * 2;
    for (let i = 0; i < n; i++) times.push(start + (i * 0.1 * windowMs) / n);
  } else if (pattern === "boundary") {
    // A full limit's worth just before the boundary at 2W and another just after it.
    const edge = 2 * windowMs;
    const span = 0.1 * windowMs;
    for (let i = 0; i < limit; i++) times.push(edge - span + (i * span) / limit);
    for (let i = 0; i < limit; i++) times.push(edge + (i * span) / limit);
  } else {
    // Bursty random: quiet and busy spells alternate, arrivals are Poisson within each spell.
    const next = rng(seed);
    let t = 0;
    let busy = false;
    let spellEnd = 0;
    const base = limit / windowMs;
    while (t < horizon) {
      if (t >= spellEnd) {
        busy = !busy;
        spellEnd = t + windowMs * (busy ? 0.15 + next() * 0.35 : 0.3 + next() * 0.7);
      }
      const rate = base * (busy ? 4 : 0.4);
      // Rounded so the server's and the browser's Math.log cannot disagree in the last bit.
      t += Math.round((-Math.log(1 - next()) / rate) * 1000) / 1000;
      if (t < horizon && t < spellEnd) times.push(t);
      else if (t >= spellEnd) t = spellEnd;
    }
  }
  return times.sort((a, b) => a - b);
}

interface Limiter {
  /** Bring internal state forward to time t without a request. */
  advance(t: number): void;
  /** Offer a request at time t (call advance first). Returns the time it reaches the backend, or null. */
  offer(t: number): number | null;
  level(t: number): number;
}

function tokenBucket({ limit, windowMs, burst }: LimiterConfig): Limiter {
  const rate = limit / windowMs; // tokens per ms
  let tokens = burst;
  let last = 0;
  return {
    advance(t) {
      tokens = Math.min(burst, tokens + (t - last) * rate);
      last = t;
    },
    offer(t) {
      if (tokens >= 1 - 1e-9) {
        tokens -= 1;
        return t;
      }
      return null;
    },
    level: () => tokens,
  };
}

/** Leaky bucket as a queue: accepted requests wait in a FIFO of `burst` slots that drains one request every window / limit ms. */
function leakyBucket({ limit, windowMs, burst }: LimiterConfig): Limiter {
  const interval = windowMs / limit;
  let lastDeparture = -Infinity;
  const departures: number[] = []; // departure times of requests still in the queue
  const prune = (t: number) => {
    while (departures.length && departures[0] <= t) departures.shift();
  };
  return {
    advance: prune,
    offer(t) {
      if (departures.length >= burst) return null;
      const leave = Math.max(t, lastDeparture + interval);
      lastDeparture = leave;
      if (leave > t) departures.push(leave);
      return leave;
    },
    level: () => departures.length,
  };
}

function fixedWindow({ limit, windowMs }: LimiterConfig): Limiter {
  let windowStart = 0;
  let count = 0;
  return {
    advance(t) {
      const start = Math.floor(t / windowMs) * windowMs;
      if (start !== windowStart) {
        windowStart = start;
        count = 0;
      }
    },
    offer(t) {
      if (count < limit) {
        count++;
        return t;
      }
      return null;
    },
    level: () => count,
  };
}

/** Keeps the timestamp of every allowed request in the last window. Exact, and costs one timestamp per allowed request. */
function slidingLog({ limit, windowMs }: LimiterConfig): Limiter {
  const log: number[] = [];
  return {
    advance(t) {
      while (log.length && log[0] <= t - windowMs) log.shift();
    },
    offer(t) {
      if (log.length < limit) {
        log.push(t);
        return t;
      }
      return null;
    },
    level: () => log.length,
  };
}

/**
 * Two counters: this window and the previous one. The estimate weights the
 * previous count by how much of it still overlaps the trailing window, which
 * assumes the previous window's requests were spread evenly.
 */
function slidingCounter({ limit, windowMs }: LimiterConfig): Limiter {
  let windowStart = 0;
  let current = 0;
  let previous = 0;
  const estimate = (t: number) => previous * (1 - (t - windowStart) / windowMs) + current;
  return {
    advance(t) {
      const start = Math.floor(t / windowMs) * windowMs;
      if (start !== windowStart) {
        previous = start - windowStart === windowMs ? current : 0;
        current = 0;
        windowStart = start;
      }
    },
    offer(t) {
      if (estimate(t) < limit) {
        current++;
        return t;
      }
      return null;
    },
    level: estimate,
  };
}

const factories: Record<Algorithm, (config: LimiterConfig) => Limiter> = {
  "token-bucket": tokenBucket,
  "leaky-bucket": leakyBucket,
  "fixed-window": fixedWindow,
  "sliding-log": slidingLog,
  "sliding-counter": slidingCounter,
};

/** Most timestamps in any half-open interval [s, s + width). Input must be sorted. */
export function maxInInterval(sorted: number[], width: number): { count: number; start: number } {
  let best = { count: 0, start: 0 };
  let lo = 0;
  for (let hi = 0; hi < sorted.length; hi++) {
    // A small tolerance so evenly spaced departures that land exactly on the edge are not double counted.
    while (sorted[hi] - sorted[lo] >= width - 1e-6) lo++;
    const count = hi - lo + 1;
    if (count > best.count) best = { count, start: sorted[lo] };
  }
  return best;
}

export function simulate(algorithm: Algorithm, config: LimiterConfig, arrivals: number[], samples = 240): RunResult {
  const limiter = factories[algorithm](config);
  const horizon = WINDOWS * config.windowMs;
  const decisions: Decision[] = [];
  const levels: LevelPoint[] = [];
  let maxDelay = 0;
  let i = 0;
  // Walk sample points and arrivals in time order so the level line shows the state between requests too.
  for (let s = 0; s <= samples; s++) {
    const sampleAt = (s / samples) * horizon;
    while (i < arrivals.length && arrivals[i] <= sampleAt) {
      const t = arrivals[i];
      limiter.advance(t);
      levels.push({ t, level: limiter.level(t) });
      const passAt = limiter.offer(t);
      decisions.push({ at: t, allowed: passAt !== null, passAt: passAt ?? t });
      if (passAt !== null) maxDelay = Math.max(maxDelay, passAt - t);
      levels.push({ t, level: limiter.level(t) });
      i++;
    }
    limiter.advance(sampleAt);
    levels.push({ t: sampleAt, level: limiter.level(sampleAt) });
  }
  const passed = decisions.filter((d) => d.allowed).map((d) => d.passAt).sort((a, b) => a - b);
  return {
    decisions,
    levels,
    allowed: passed.length,
    rejected: decisions.length - passed.length,
    maxInWindow: maxInInterval(passed, config.windowMs),
    maxDelay,
  };
}

/** What each limiter stores per client key, for the memory comparison. */
export function stateSize(algorithm: Algorithm, limit: number): { values: number; bytes: number; describe: string } {
  switch (algorithm) {
    case "token-bucket":
      return { values: 2, bytes: 16, describe: "token count and last refill time" };
    case "leaky-bucket":
      return { values: 2, bytes: 16, describe: "queue length and last drain time, plus the queued requests themselves" };
    case "fixed-window":
      return { values: 2, bytes: 16, describe: "window start and a counter" };
    case "sliding-log":
      return { values: limit, bytes: limit * 8, describe: `one 8-byte timestamp per allowed request, up to ${limit}` };
    case "sliding-counter":
      return { values: 3, bytes: 24, describe: "window start and two counters" };
  }
}

/** Worst case admitted in one window for a token bucket: a full bucket plus a window's refill. */
export const tokenBucketWorstCase = ({ limit, burst }: LimiterConfig) => burst + limit;
