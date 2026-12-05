/**
 * A FIFO queue in front of c consumers, as a discrete-event simulation, plus
 * the M/M/c closed form to compare it with. Pure and deterministic: every
 * random draw comes from seeded generators, one stream each for arrivals,
 * service times and failures, so changing one control does not reshuffle the
 * others' randomness.
 *
 * Simulation time is in milliseconds; rates in the config are per second.
 */

export type Policy = "unbounded" | "drop" | "backpressure";

export interface QueueConfig {
  /** Offered arrivals per second (Poisson). */
  lambda: number;
  consumers: number;
  /** Mean service time per attempt, ms. */
  serviceMs: number;
  /** Coefficient of variation of the service time: 0 constant, 1 exponential, above 1 burstier. */
  cv: number;
  /** Waiting slots when the queue is bounded. */
  capacity: number;
  policy: Policy;
  /** Probability that one processing attempt fails. */
  failRate: number;
  /** Retries allowed after the first attempt before a message is dead-lettered. */
  retries: number;
  /** Messages the producer offers in the run. */
  messages: number;
  seed: number;
}

export interface Snapshot {
  t: number;
  queued: number;
  busy: number;
  blocked: boolean;
  done: number;
  dropped: number;
  dead: number;
}

export interface QueueRun {
  snapshots: Snapshot[];
  /** Queueing delay of each admitted message before its first service, with its arrival time. */
  waits: { at: number; wait: number }[];
  completed: number;
  dropped: number;
  dead: number;
  offered: number;
  /** Total attempts started, including retries. */
  attempts: number;
  /** Time from the first arrival to the last event, ms. */
  duration: number;
  /** Share of the run the producer spent blocked by backpressure. */
  blockedShare: number;
  maxQueued: number;
}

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

/**
 * Server and browser engines may disagree in the last bit of Math.log or
 * Math.exp; rounding every draw to a microsecond keeps both renders identical.
 */
const round = (value: number) => Math.round(value * 1000) / 1000;

const exponential = (next: () => number, mean: number) => round(-Math.log(1 - next()) * mean);

function normal(next: () => number) {
  const u = 1 - next();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next());
}

/** Gamma(shape, scale) by Marsaglia and Tsang, with the shape < 1 boost. */
function gamma(next: () => number, shape: number, scale: number): number {
  if (shape < 1) return gamma(next, shape + 1, scale) * (1 - next()) ** (1 / shape);
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x: number;
    let v: number;
    do {
      x = normal(next);
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = 1 - next();
    if (Math.log(u) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v * scale;
  }
}

/** A service time with the given mean and coefficient of variation. cv = 1 is exactly exponential. */
export function serviceTime(next: () => number, mean: number, cv: number): number {
  if (cv <= 0) return mean;
  if (Math.abs(cv - 1) < 1e-9) return exponential(next, mean);
  const shape = 1 / (cv * cv);
  return round(gamma(next, shape, mean / shape));
}

/** A min-heap of consumer completion events. */
class Completions {
  private items: { t: number; consumer: number }[] = [];
  get size() {
    return this.items.length;
  }
  peek() {
    return this.items[0];
  }
  push(item: { t: number; consumer: number }) {
    const a = this.items;
    a.push(item);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].t <= a[i].t) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.items;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l].t < a[m].t) m = l;
        if (r < a.length && a[r].t < a[m].t) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

interface Message {
  arrivedAt: number;
  enqueuedAt: number;
  attempts: number;
  started: boolean;
}

export function simulate(config: QueueConfig): QueueRun {
  const { lambda, consumers, serviceMs, cv, capacity, policy, failRate, retries, messages, seed } = config;
  const arrivalsRng = rng(seed * 3 + 1);
  const serviceRng = rng(seed * 3 + 2);
  const failRng = rng(seed * 3 + 3);
  const meanGap = 1000 / lambda;
  const bounded = policy !== "unbounded";

  const queue: Message[] = [];
  let head = 0; // queue is an array with a moving head, cheaper than shift()
  const queued = () => queue.length - head;
  const working: (Message | null)[] = Array.from({ length: consumers }, () => null);
  const free: number[] = Array.from({ length: consumers }, (_, i) => consumers - 1 - i);
  const completions = new Completions();

  const snapshots: Snapshot[] = [];
  const waits: { at: number; wait: number }[] = [];
  let generated = 0;
  let nextArrival = exponential(arrivalsRng, meanGap);
  let blocked: Message | null = null;
  let blockedSince = 0;
  let blockedTotal = 0;
  let completed = 0;
  let dropped = 0;
  let dead = 0;
  let attempts = 0;
  let maxQueued = 0;
  let now = 0;
  const firstArrival = nextArrival;

  const snap = () =>
    snapshots.push({ t: now, queued: queued(), busy: consumers - free.length, blocked: blocked !== null, done: completed, dropped, dead });

  const start = (msg: Message) => {
    const consumer = free.pop()!;
    working[consumer] = msg;
    if (!msg.started) {
      msg.started = true;
      waits.push({ at: msg.arrivedAt, wait: round(now - msg.arrivedAt) });
    }
    msg.attempts++;
    attempts++;
    completions.push({ t: now + serviceTime(serviceRng, serviceMs, cv), consumer });
  };

  const enqueue = (msg: Message) => {
    msg.enqueuedAt = now;
    queue.push(msg);
    maxQueued = Math.max(maxQueued, queued());
  };

  snapshots.push({ t: 0, queued: 0, busy: 0, blocked: false, done: 0, dropped: 0, dead: 0 });
  for (;;) {
    const arrivalPending = generated < messages && blocked === null;
    const completion = completions.size ? completions.peek() : null;
    if (!arrivalPending && !completion) break;

    if (arrivalPending && (!completion || nextArrival <= completion.t)) {
      now = nextArrival;
      generated++;
      const msg: Message = { arrivedAt: now, enqueuedAt: now, attempts: 0, started: false };
      if (free.length) start(msg);
      else if (!bounded || queued() < capacity) enqueue(msg);
      else if (policy === "drop") dropped++;
      else {
        // Backpressure: the producer holds this message and stops producing until a slot frees.
        blocked = msg;
        blockedSince = now;
      }
      if (blocked === null) nextArrival = now + exponential(arrivalsRng, meanGap);
    } else {
      const { t, consumer } = completions.pop();
      now = t;
      const msg = working[consumer]!;
      working[consumer] = null;
      free.push(consumer);
      if (failRate > 0 && failRng() < failRate) {
        // Retries go to the back of the queue and bypass the bound: the work was already admitted.
        if (msg.attempts <= retries) enqueue(msg);
        else dead++;
      } else completed++;
      if (queued()) start(queue[head++]);
      if (blocked && queued() < capacity) {
        const waiting = blocked;
        blocked = null;
        blockedTotal += now - blockedSince;
        waiting.arrivedAt = now; // its queueing delay starts once it is admitted
        if (free.length) start(waiting);
        else enqueue(waiting);
        nextArrival = now + exponential(arrivalsRng, meanGap);
      }
    }
    snap();
  }

  const duration = Math.max(1, now - firstArrival);
  return {
    snapshots,
    waits,
    completed,
    dropped,
    dead,
    offered: generated,
    attempts,
    duration,
    blockedShare: blockedTotal / duration,
    maxQueued,
  };
}

/** Snapshot in force at time t (binary search). */
export function snapshotAt(snapshots: Snapshot[], t: number): Snapshot {
  let lo = 0;
  let hi = snapshots.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (snapshots[mid].t <= t) lo = mid;
    else hi = mid - 1;
  }
  return snapshots[lo];
}

export function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return 0;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1));
  return sorted[i];
}

/** Probability that an arrival has to wait in an M/M/c queue (Erlang C). */
export function erlangC(c: number, lambda: number, mu: number): number {
  const a = lambda / mu;
  const rho = a / c;
  if (rho >= 1) return 1;
  let term = 1;
  let sum = 1; // k = 0
  for (let k = 1; k < c; k++) {
    term *= a / k;
    sum += term;
  }
  const last = (term * a) / c / (1 - rho); // a^c / c! / (1 - rho)
  return last / (sum + last);
}

/** Mean time in queue for M/M/c, in the same time unit as 1 / mu. Infinite at or above rho = 1. */
export function mmcWait(c: number, lambda: number, mu: number): number {
  if (lambda >= c * mu) return Infinity;
  return erlangC(c, lambda, mu) / (c * mu - lambda);
}

/**
 * Allen-Cunneen approximation for M/G/c: scale the M/M/c wait by (ca^2 + cs^2) / 2,
 * with ca = 1 for Poisson arrivals. Exact for c = 1 (Pollaczek-Khinchine).
 */
export const mgcWait = (c: number, lambda: number, mu: number, cv: number) => (mmcWait(c, lambda, mu) * (1 + cv * cv)) / 2;

/** Expected attempts per message with failure probability f and r retries: 1 + f + ... + f^r. */
export const expectedAttempts = (f: number, r: number) => (f >= 1 ? r + 1 : (1 - f ** (r + 1)) / (1 - f));

/** Expected share of messages dead-lettered: every one of r + 1 attempts failed. */
export const deadShare = (f: number, r: number) => f ** (r + 1);
