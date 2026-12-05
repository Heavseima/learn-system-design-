/**
 * Cache simulator. A Zipf-distributed stream of reads over K keys (key 0 is
 * the most popular) is replayed through a fixed-size cache under LRU, LFU or
 * FIFO eviction, with an optional TTL. Every policy sees the same stream.
 */

export type Policy = "lru" | "lfu" | "fifo";

export const POLICIES: { value: Policy; label: string }[] = [
  { value: "lru", label: "LRU" },
  { value: "lfu", label: "LFU" },
  { value: "fifo", label: "FIFO" },
];

export interface CacheInputs {
  policy: Policy;
  /** Number of distinct keys. */
  keys: number;
  /** Zipf exponent: 0 is uniform, 1 is classic Zipf, higher is more skewed. */
  skew: number;
  /** Entries the cache holds. */
  capacity: number;
  /** Seconds; 0 means no expiry. */
  ttlS: number;
  /** Reads per second, used to turn request counts into time for the TTL. */
  rate: number;
  requests: number;
  tCacheMs: number;
  tDbMs: number;
  seed: number;
}

export const DEFAULTS: CacheInputs = {
  policy: "lru",
  keys: 10_000,
  skew: 1,
  capacity: 500,
  ttlS: 0,
  rate: 200,
  requests: 20_000,
  tCacheMs: 0.5,
  tDbMs: 50,
  seed: 11,
};

export const WINDOWS = 40;

/* ---------- Seeded randomness and the workload ---------- */

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Probability of each key under Zipf(s): p(rank r) ∝ 1 / r^s, ranks from 1. */
export function zipfProbabilities(keys: number, skew: number): Float64Array {
  const p = new Float64Array(keys);
  let sum = 0;
  for (let i = 0; i < keys; i++) {
    p[i] = 1 / (i + 1) ** skew;
    sum += p[i];
  }
  for (let i = 0; i < keys; i++) p[i] /= sum;
  return p;
}

/** Draw `n` keys by inverse transform on the cumulative distribution. */
export function zipfStream(keys: number, skew: number, n: number, seed: number): Int32Array {
  const p = zipfProbabilities(keys, skew);
  const cdf = new Float64Array(keys);
  let acc = 0;
  for (let i = 0; i < keys; i++) {
    acc += p[i];
    cdf[i] = acc;
  }
  cdf[keys - 1] = 1;
  const rand = mulberry32(seed);
  const out = new Int32Array(n);
  for (let j = 0; j < n; j++) {
    const u = rand();
    let lo = 0;
    let hi = keys - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] > u) hi = mid;
      else lo = mid + 1;
    }
    out[j] = lo;
  }
  return out;
}

/** The best a fixed cache can do on an independent stream with no TTL: hold the C most popular keys. */
export function idealHitRatio(keys: number, skew: number, capacity: number): number {
  const p = zipfProbabilities(keys, skew);
  let h = 0;
  for (let i = 0; i < Math.min(capacity, keys); i++) h += p[i];
  return h;
}

/* ---------- Caches ---------- */

export interface Cache {
  /** Read a key at time `now` (s). Returns true on a hit; on a miss the key is loaded and stored. */
  read(key: number, now: number): boolean;
  /** Keys held and not yet expired at `now`. */
  contents(now: number): number[];
  readonly size: number;
}

/** LRU and FIFO share a Map in insertion order; LRU re-inserts on a hit, FIFO does not. */
class OrderedCache implements Cache {
  private entries = new Map<number, number>();
  constructor(
    private capacity: number,
    private ttl: number,
    private touchOnHit: boolean,
  ) {}
  get size() {
    return this.entries.size;
  }
  read(key: number, now: number) {
    const expires = this.entries.get(key);
    if (expires !== undefined) {
      if (expires > now) {
        if (this.touchOnHit) {
          this.entries.delete(key);
          this.entries.set(key, expires);
        }
        return true;
      }
      this.entries.delete(key);
    }
    if (this.capacity <= 0) return false;
    if (this.entries.size >= this.capacity) this.entries.delete(this.entries.keys().next().value!);
    this.entries.set(key, this.ttl > 0 ? now + this.ttl : Infinity);
    return false;
  }
  contents(now: number) {
    return [...this.entries].filter(([, e]) => e > now).map(([k]) => k);
  }
}

/** O(1) LFU: frequency buckets, least recently used first within a bucket. */
class LfuCache implements Cache {
  private entries = new Map<number, { freq: number; expires: number }>();
  private buckets = new Map<number, Set<number>>();
  private minFreq = 0;
  constructor(
    private capacity: number,
    private ttl: number,
  ) {}
  get size() {
    return this.entries.size;
  }
  private bucket(freq: number) {
    let b = this.buckets.get(freq);
    if (!b) this.buckets.set(freq, (b = new Set()));
    return b;
  }
  private remove(key: number) {
    const e = this.entries.get(key)!;
    const b = this.buckets.get(e.freq)!;
    b.delete(key);
    if (b.size === 0) this.buckets.delete(e.freq);
    this.entries.delete(key);
  }
  read(key: number, now: number) {
    const e = this.entries.get(key);
    if (e) {
      if (e.expires > now) {
        const b = this.buckets.get(e.freq)!;
        b.delete(key);
        if (b.size === 0) {
          this.buckets.delete(e.freq);
          if (this.minFreq === e.freq) this.minFreq = e.freq + 1;
        }
        e.freq++;
        this.bucket(e.freq).add(key);
        return true;
      }
      // An expired entry is a miss; its count is forgotten with it.
      this.remove(key);
    }
    if (this.capacity <= 0) return false;
    if (this.entries.size >= this.capacity) {
      // minFreq can be stale after an expiry removal; walk up to the next live bucket.
      let f = this.minFreq;
      while (!this.buckets.has(f)) f = f < 1 ? 1 : f + 1;
      const victim = this.buckets.get(f)!.values().next().value!;
      this.remove(victim);
    }
    this.entries.set(key, { freq: 1, expires: this.ttl > 0 ? now + this.ttl : Infinity });
    this.bucket(1).add(key);
    this.minFreq = 1;
    return false;
  }
  contents(now: number) {
    return [...this.entries].filter(([, e]) => e.expires > now).map(([k]) => k);
  }
}

export function makeCache(policy: Policy, capacity: number, ttlS: number): Cache {
  if (policy === "lfu") return new LfuCache(capacity, ttlS);
  return new OrderedCache(capacity, ttlS, policy === "lru");
}

/* ---------- Replay ---------- */

export interface PolicyResult {
  policy: Policy;
  /** Hit ratio in each of WINDOWS equal slices of the run, with the time at the end of the slice. */
  series: { x: number; y: number }[];
  overall: number;
  /** Hit ratio over the second half, after the cache has warmed up. */
  steady: number;
  /** Keys held at the end of the run. */
  contents: number[];
}

export function replay(policy: Policy, stream: Int32Array, inputs: Pick<CacheInputs, "capacity" | "ttlS" | "rate">): PolicyResult {
  const cache = makeCache(policy, inputs.capacity, inputs.ttlS);
  const n = stream.length;
  const per = Math.max(1, Math.floor(n / WINDOWS));
  const series: { x: number; y: number }[] = [];
  let hits = 0;
  let windowHits = 0;
  let secondHalfHits = 0;
  const half = Math.floor(n / 2);
  for (let i = 0; i < n; i++) {
    const now = i / inputs.rate;
    const hit = cache.read(stream[i], now);
    if (hit) {
      hits++;
      windowHits++;
      if (i >= half) secondHalfHits++;
    }
    if ((i + 1) % per === 0) {
      series.push({ x: (i + 1) / inputs.rate, y: windowHits / per });
      windowHits = 0;
    }
  }
  return {
    policy,
    series,
    overall: n ? hits / n : 0,
    steady: n - half ? secondHalfHits / (n - half) : 0,
    contents: cache.contents(n / inputs.rate),
  };
}

export function runAll(inputs: CacheInputs) {
  const stream = zipfStream(inputs.keys, inputs.skew, inputs.requests, inputs.seed);
  return POLICIES.map(({ value }) => replay(value, stream, inputs));
}

/** The lesson's formula: average read latency with hit ratio h. */
export function averageLatency(h: number, tCacheMs: number, tDbMs: number) {
  return tCacheMs + (1 - h) * tDbMs;
}

/* ---------- What the cache holds, by popularity ---------- */

export interface RankBin {
  /** Ranks covered, 1-based inclusive. */
  from: number;
  to: number;
  /** Share of all reads that go to keys in this bin. */
  demand: number;
  /** Share of this bin's keys held in the cache. */
  cached: number;
}

/** Log-spaced bins over popularity rank, so the head and the long tail are both visible. */
export function rankBins(keys: number, skew: number, contents: number[], bins = 32): RankBin[] {
  const p = zipfProbabilities(keys, skew);
  const held = new Uint8Array(keys);
  for (const k of contents) held[k] = 1;
  const out: RankBin[] = [];
  let start = 0;
  for (let b = 0; b < bins && start < keys; b++) {
    const end = Math.max(start + 1, Math.min(keys, Math.round(keys ** ((b + 1) / bins))));
    let demand = 0;
    let cached = 0;
    for (let i = start; i < end; i++) {
      demand += p[i];
      cached += held[i];
    }
    out.push({ from: start + 1, to: end, demand, cached: cached / (end - start) });
    start = end;
  }
  return out;
}

/* ---------- Stampede on one hot key ---------- */

export type Strategy = "none" | "coalesce" | "swr";
export type Outcome = "rebuild" | "wait" | "stale" | "hit";

export interface StampedeInputs {
  /** Reads per second of the hot key. */
  readsPerSec: number;
  /** Milliseconds to rebuild the value from the database. */
  rebuildMs: number;
  /** Application instances sharing the load; coalescing is per instance. */
  instances: number;
}

export interface StampedeResult {
  strategy: Strategy;
  rebuilds: number;
  /** Reads that waited for a rebuild in flight. */
  waited: number;
  /** Reads answered with the old value while a refresh ran. */
  stale: number;
  /** Per arrival, in order, at time k / R seconds. */
  outcomes: Outcome[];
}

/** Arrivals in the rebuild window [0, T): every k with k / R < T / 1000, so ⌈R × T / 1000⌉. Integer maths avoids float edges. */
export function arrivalsInWindow({ readsPerSec, rebuildMs }: Pick<StampedeInputs, "readsPerSec" | "rebuildMs">) {
  let k = 0;
  while (k * 1000 < readsPerSec * rebuildMs) k++;
  return k;
}

/**
 * The key expires at t = 0. Reads arrive evenly, R a second, spread round robin
 * over the instances, and we follow them until 1.5 × T.
 * - none: every read that misses starts its own rebuild, until the first finishes at T.
 * - coalesce: one rebuild per instance; later reads on that instance wait for it.
 * - swr: the expired value is still served; one refresh, guarded by a short lock in
 *   the cache, runs in the background and nobody waits.
 */
export function stampede(strategy: Strategy, inputs: StampedeInputs, horizon = 1.5): StampedeResult {
  const { readsPerSec: R, rebuildMs: T, instances } = inputs;
  const outcomes: Outcome[] = [];
  const inFlight = new Uint8Array(Math.max(1, instances));
  let refreshing = false;
  let rebuilds = 0;
  let waited = 0;
  let stale = 0;
  for (let k = 0; k * 1000 < R * T * horizon; k++) {
    // The first rebuild starts at t = 0 and lands at T; from then on everyone hits.
    if (k * 1000 >= R * T) {
      outcomes.push("hit");
      continue;
    }
    const instance = k % Math.max(1, instances);
    if (strategy === "none") {
      rebuilds++;
      outcomes.push("rebuild");
    } else if (strategy === "coalesce") {
      if (inFlight[instance]) {
        waited++;
        outcomes.push("wait");
      } else {
        inFlight[instance] = 1;
        rebuilds++;
        outcomes.push("rebuild");
      }
    } else {
      if (!refreshing) {
        refreshing = true;
        rebuilds++;
      }
      stale++;
      outcomes.push("stale");
    }
  }
  return { strategy, rebuilds, waited, stale, outcomes };
}
