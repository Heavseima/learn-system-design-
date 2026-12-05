/**
 * Discrete-event simulation of a load balancer in front of a small pool.
 *
 * Requests arrive as a Poisson process. Each server runs WORKERS requests at
 * once and queues the rest first in, first out. Service times are lognormal
 * with a chosen mean and coefficient of variation. Arrivals and service-time
 * draws come from one seeded stream and the balancer's own random choices from
 * another, so every algorithm sees exactly the same traffic (common random
 * numbers): differences between algorithms are the algorithms, not luck.
 */

export type Algorithm = "round-robin" | "random" | "least-connections" | "two-choices" | "weighted";

export const ALGORITHMS: { value: Algorithm; label: string }[] = [
  { value: "round-robin", label: "Round robin" },
  { value: "random", label: "Random" },
  { value: "least-connections", label: "Least connections" },
  { value: "two-choices", label: "Power of two choices" },
  { value: "weighted", label: "Weighted round robin" },
];

export const WORKERS = 4;
export const FRAMES = 120;

export interface LbInputs {
  algorithm: Algorithm;
  servers: number;
  /** Requests per second offered to the pool. */
  arrivalRate: number;
  /** Mean service time on a healthy server, ms. */
  serviceMs: number;
  /** Coefficient of variation of the service time (0 = every request takes exactly the mean). */
  cv: number;
  /** Server 1 takes this many times longer per request. 1 = no slow server. */
  slowFactor: number;
  /** Take the last server down a quarter of the way through the run. */
  serverDown: boolean;
  /** Seconds between health checks; the balancer stops using a dead server at the first check after it dies. */
  healthIntervalS: number;
  /** Weighted round robin: weights set to each server's real speed, or left equal. */
  weightsKnowSlow: boolean;
  requests: number;
  seed: number;
}

export const DEFAULTS: LbInputs = {
  algorithm: "round-robin",
  servers: 6,
  arrivalRate: 360,
  serviceMs: 40,
  cv: 0.5,
  slowFactor: 3,
  serverDown: false,
  healthIntervalS: 2,
  weightsKnowSlow: true,
  requests: 4000,
  seed: 7,
};

/* ---------- Seeded randomness ---------- */

/** mulberry32: a small, fast, well-distributed 32-bit PRNG. Returns [0, 1). */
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

function exponential(rand: () => number, mean: number) {
  return -Math.log(1 - rand()) * mean;
}

/** Lognormal with the given mean and coefficient of variation. */
export function lognormal(rand: () => number, mean: number, cv: number) {
  if (cv <= 0) return mean;
  const sigma2 = Math.log(1 + cv * cv);
  const mu = Math.log(mean) - sigma2 / 2;
  const u1 = 1 - rand();
  const u2 = rand();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return Math.exp(mu + Math.sqrt(sigma2) * z);
}

/* ---------- A minimal binary min-heap of numbers ---------- */

class MinHeap {
  private a: number[] = [];
  get size() {
    return this.a.length;
  }
  peek() {
    return this.a[0];
  }
  clear() {
    this.a.length = 0;
  }
  push(v: number) {
    const a = this.a;
    a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p] <= a[i]) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop()!;
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l] < a[m]) m = l;
        if (r < a.length && a[r] < a[m]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

/* ---------- Simulation ---------- */

export interface ServerResult {
  sent: number;
  completed: number;
  failed: number;
  maxQueue: number;
  meanLatencyMs: number;
}

export interface Frame {
  t: number;
  servers: { inFlight: number; queued: number; state: "up" | "down" | "removed" }[];
}

export interface LbResult {
  algorithm: Algorithm;
  durationS: number;
  completed: number;
  /** Sent to the dead server before the balancer noticed. */
  sentToDead: number;
  /** In flight or queued on the server when it died. */
  lostInFlight: number;
  failed: number;
  p50Ms: number;
  p99Ms: number;
  meanMs: number;
  maxQueue: number;
  perServer: ServerResult[];
  /** Offered load over the capacity of the servers that are up, 0 to infinity. */
  utilisation: number;
  downAtS: number | null;
  detectedAtS: number | null;
  frames: Frame[];
}

/** The traffic, identical for every algorithm: arrival times (s) and base service times (ms). */
export function makeTraffic(inputs: Pick<LbInputs, "requests" | "arrivalRate" | "serviceMs" | "cv" | "seed">) {
  const rand = mulberry32(inputs.seed);
  const arrivals = new Float64Array(inputs.requests);
  const service = new Float64Array(inputs.requests);
  let t = 0;
  for (let k = 0; k < inputs.requests; k++) {
    t += exponential(rand, 1 / inputs.arrivalRate);
    arrivals[k] = t;
    service[k] = lognormal(rand, inputs.serviceMs, inputs.cv);
  }
  return { arrivals, service };
}

/** Nearest-rank percentile of a sorted array. */
export function percentile(sorted: ArrayLike<number>, p: number) {
  if (sorted.length === 0) return 0;
  const rank = Math.max(1, Math.ceil(p * sorted.length));
  return sorted[rank - 1];
}

export function weightsFor(inputs: Pick<LbInputs, "servers" | "slowFactor" | "weightsKnowSlow">): number[] {
  // Integer weights so smooth WRR cycles exactly: healthy servers get the slow factor, the slow one gets 1.
  const fast = inputs.weightsKnowSlow ? Math.max(1, Math.round(inputs.slowFactor)) : 1;
  return Array.from({ length: inputs.servers }, (_, i) => (i === 0 ? 1 : fast));
}

export function simulate(inputs: LbInputs, traffic = makeTraffic(inputs), withFrames = true): LbResult {
  const { arrivals, service } = traffic;
  const n = arrivals.length;
  const S = inputs.servers;
  const choose = mulberry32(inputs.seed ^ 0x9e3779b9);
  const factor = (s: number) => (s === 0 ? inputs.slowFactor : 1);
  const durationS = n > 0 ? arrivals[n - 1] : 0;

  const dead = inputs.serverDown ? S - 1 : -1;
  const downAt = inputs.serverDown ? durationS * 0.25 : Infinity;
  const h = inputs.healthIntervalS;
  const detectAt = inputs.serverDown ? Math.ceil(downAt / h) * h : Infinity;

  const inSystem = Array.from({ length: S }, () => new MinHeap());
  const workerFree = Array.from({ length: S }, () => new Float64Array(WORKERS));
  const server = new Int16Array(n);
  const finish = new Float64Array(n);
  // 0 = completed, 1 = sent to a dead server, 2 = lost when the server died
  const outcome = new Uint8Array(n);
  const perServer: ServerResult[] = Array.from({ length: S }, () => ({ sent: 0, completed: 0, failed: 0, maxQueue: 0, meanLatencyMs: 0 }));
  const weights = weightsFor(inputs);
  const current = new Float64Array(S);
  let rr = 0;
  let deathApplied = false;

  for (let k = 0; k < n; k++) {
    const t = arrivals[k];

    if (!deathApplied && t >= downAt) {
      deathApplied = true;
      for (let j = 0; j < k; j++) {
        if (server[j] === dead && outcome[j] === 0 && finish[j] > downAt) {
          outcome[j] = 2;
          finish[j] = downAt;
        }
      }
      inSystem[dead].clear();
      workerFree[dead].fill(downAt);
    }

    for (let s = 0; s < S; s++) {
      const heap = inSystem[s];
      while (heap.size > 0 && heap.peek() <= t) heap.pop();
    }

    // The servers the balancer believes are healthy.
    const candidates: number[] = [];
    for (let s = 0; s < S; s++) if (!(s === dead && t >= detectAt)) candidates.push(s);

    let pick: number;
    switch (inputs.algorithm) {
      case "round-robin":
        pick = candidates[rr++ % candidates.length];
        break;
      case "random":
        pick = candidates[Math.floor(choose() * candidates.length)];
        break;
      case "least-connections": {
        let best = Infinity;
        let ties = 0;
        pick = candidates[0];
        for (const s of candidates) {
          const c = inSystem[s].size;
          if (c < best) {
            best = c;
            pick = s;
            ties = 1;
          } else if (c === best) {
            // Reservoir sampling over ties, so a tie does not always favour server 1.
            ties++;
            if (choose() * ties < 1) pick = s;
          }
        }
        break;
      }
      case "two-choices": {
        const a = Math.floor(choose() * candidates.length);
        let b = Math.floor(choose() * (candidates.length - 1));
        if (b >= a) b++;
        const sa = candidates[a];
        const sb = candidates.length > 1 ? candidates[b] : sa;
        const ca = inSystem[sa].size;
        const cb = inSystem[sb].size;
        pick = ca < cb ? sa : cb < ca ? sb : choose() < 0.5 ? sa : sb;
        break;
      }
      case "weighted": {
        // Smooth weighted round robin, as in nginx.
        let total = 0;
        pick = candidates[0];
        for (const s of candidates) {
          current[s] += weights[s];
          total += weights[s];
          if (current[s] > current[pick]) pick = s;
        }
        current[pick] -= total;
        break;
      }
    }

    server[k] = pick;
    perServer[pick].sent++;
    if (pick === dead && t >= downAt) {
      outcome[k] = 1;
      finish[k] = t;
      continue;
    }
    const free = workerFree[pick];
    let w = 0;
    for (let i = 1; i < WORKERS; i++) if (free[i] < free[w]) w = i;
    const start = Math.max(t, free[w]);
    const end = start + (service[k] * factor(pick)) / 1000;
    free[w] = end;
    finish[k] = end;
    inSystem[pick].push(end);
    const queued = Math.max(0, inSystem[pick].size - WORKERS);
    if (queued > perServer[pick].maxQueue) perServer[pick].maxQueue = queued;
  }

  const latencies: number[] = [];
  const sums = new Float64Array(S);
  let sentToDead = 0;
  let lostInFlight = 0;
  for (let k = 0; k < n; k++) {
    const s = server[k];
    if (outcome[k] === 0) {
      const ms = (finish[k] - arrivals[k]) * 1000;
      latencies.push(ms);
      sums[s] += ms;
      perServer[s].completed++;
    } else {
      perServer[s].failed++;
      if (outcome[k] === 1) sentToDead++;
      else lostInFlight++;
    }
  }
  latencies.sort((a, b) => a - b);
  for (let s = 0; s < S; s++) perServer[s].meanLatencyMs = perServer[s].completed ? sums[s] / perServer[s].completed : 0;

  let capacity = 0;
  for (let s = 0; s < S; s++) if (s !== dead) capacity += (WORKERS * 1000) / (inputs.serviceMs * factor(s));

  const frames: Frame[] = [];
  if (withFrames) {
    for (let f = 0; f < FRAMES; f++) {
      const ft = (durationS * f) / (FRAMES - 1);
      const counts = new Int32Array(S);
      for (let k = 0; k < n && arrivals[k] <= ft; k++) if (finish[k] > ft) counts[server[k]]++;
      frames.push({
        t: ft,
        servers: Array.from({ length: S }, (_, s) => ({
          inFlight: Math.min(counts[s], WORKERS),
          queued: Math.max(0, counts[s] - WORKERS),
          state: s === dead && ft >= detectAt ? "removed" : s === dead && ft >= downAt ? "down" : "up",
        })),
      });
    }
  }

  return {
    algorithm: inputs.algorithm,
    durationS,
    completed: latencies.length,
    sentToDead,
    lostInFlight,
    failed: sentToDead + lostInFlight,
    p50Ms: percentile(latencies, 0.5),
    p99Ms: percentile(latencies, 0.99),
    meanMs: latencies.length ? latencies.reduce((a, b) => a + b, 0) / latencies.length : 0,
    maxQueue: Math.max(0, ...perServer.map((p) => p.maxQueue)),
    perServer,
    utilisation: capacity > 0 ? inputs.arrivalRate / capacity : Infinity,
    downAtS: inputs.serverDown ? downAt : null,
    detectedAtS: inputs.serverDown ? (detectAt <= durationS ? detectAt : null) : null,
    frames,
  };
}

/** Run every algorithm on the same traffic. */
export function compareAll(inputs: LbInputs) {
  const traffic = makeTraffic(inputs);
  return ALGORITHMS.map(({ value }) => simulate({ ...inputs, algorithm: value }, traffic, false));
}

/** Total requests waiting in queues across the pool, sampled over the run. */
export function queueSeries(result: LbResult) {
  return result.frames.map((f) => ({ x: f.t, y: f.servers.reduce((sum, s) => sum + s.queued, 0) }));
}
