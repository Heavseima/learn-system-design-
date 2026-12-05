/**
 * Leaderless quorum replication, one write followed by one read. Pure and
 * deterministic: latencies come from a seeded PRNG, so a trial number always
 * produces the same story on server and client.
 *
 * Times are in milliseconds from the moment the write is sent.
 */

export type ReplicaStatus = "up" | "down" | "partitioned";

export interface QuorumConfig {
  n: number;
  r: number;
  w: number;
  /** One entry per replica; length n. */
  statuses: ReplicaStatus[];
  /** Median one-replica round trip, ms. */
  medianMs: number;
  /** Lognormal sigma of the per-replica round trip. 0 means every replica takes exactly the median. */
  spread: number;
  /** Extra time before replicas outside the write quorum apply the write, ms. */
  lagMs: number;
  /** Gap between the write returning and the read being sent, ms. */
  readDelayMs: number;
}

export interface ReplicaTrace {
  index: number;
  status: ReplicaStatus;
  /** When this replica applied the new version, or null if it never received it. */
  appliedAt: number | null;
  /** Counted towards the W acknowledgements the write waited for. */
  inWriteQuorum: boolean;
  /** When this replica's read reply arrived at the coordinator, or null if it cannot answer. */
  repliedAt: number | null;
  /** Counted among the first R replies. */
  inReadQuorum: boolean;
  /** Version this replica returned to the read: 1 is the old value, 2 the new. */
  version: 1 | 2 | null;
}

export interface Trial {
  replicas: ReplicaTrace[];
  acks: number;
  writeOk: boolean;
  /** When the write returned to the client, or when the coordinator stopped waiting if it failed. */
  writeDoneAt: number;
  readSentAt: number;
  replies: number;
  readOk: boolean;
  readDoneAt: number | null;
  /** Highest version among the first R replies. */
  readVersion: 1 | 2 | null;
  /** The write succeeded, the read succeeded, and the read still returned the old value. */
  stale: boolean;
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

function normal(next: () => number) {
  const u = 1 - next();
  const v = next();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** A lognormal round trip with the given median and sigma. */
export const latency = (next: () => number, medianMs: number, spread: number) => round(medianMs * Math.exp(spread * normal(next)));

/**
 * Math.exp and friends may differ in the last bit between the server's and the
 * browser's JavaScript engine. Rounding to a microsecond keeps the server render
 * and the hydrated client identical.
 */
export const round = (value: number) => Math.round(value * 1000) / 1000;

export function trial(config: QuorumConfig, seed: number): Trial {
  const { n, r, w, statuses, medianMs, spread, lagMs, readDelayMs } = config;
  const next = rng(seed * 7919 + 17);
  // Draw every latency up front so a replica's numbers do not shift when another replica's status changes.
  const writeRtt = Array.from({ length: n }, () => latency(next, medianMs, spread));
  const readRtt = Array.from({ length: n }, () => latency(next, medianMs, spread));

  const replicas: ReplicaTrace[] = statuses.slice(0, n).map((status, index) => ({
    index,
    status,
    appliedAt: null,
    inWriteQuorum: false,
    repliedAt: null,
    inReadQuorum: false,
    version: null,
  }));

  // Write: sent to every replica the coordinator can reach. The W fastest are the quorum the client waits for;
  // the rest apply after the replication lag.
  const reachable = replicas.filter((rep) => rep.status === "up").sort((a, b) => writeRtt[a.index] - writeRtt[b.index]);
  reachable.forEach((rep, rank) => {
    rep.inWriteQuorum = rank < w;
    rep.appliedAt = writeRtt[rep.index] + (rank < w ? 0 : lagMs);
  });
  const acks = reachable.length;
  const writeOk = acks >= w;
  const quorumAcks = reachable.slice(0, w);
  const writeDoneAt = quorumAcks.length ? Math.max(...quorumAcks.map((rep) => rep.appliedAt ?? 0)) : 0;

  // Read: down replicas cannot answer; partitioned ones missed the write but the reader can reach them.
  const readSentAt = writeDoneAt + readDelayMs;
  const answering = replicas.filter((rep) => rep.status !== "down").sort((a, b) => readRtt[a.index] - readRtt[b.index]);
  for (const rep of answering) {
    // A replica answers with what it holds when the request reaches it, half way through its round trip.
    const arrives = readSentAt + readRtt[rep.index] / 2;
    rep.version = rep.appliedAt !== null && rep.appliedAt <= arrives ? 2 : 1;
    rep.repliedAt = readSentAt + readRtt[rep.index];
  }
  const counted = answering.slice(0, r);
  counted.forEach((rep) => (rep.inReadQuorum = true));
  const readOk = answering.length >= r;
  const readVersion = readOk ? (Math.max(...counted.map((rep) => rep.version ?? 1)) as 1 | 2) : null;
  const readDoneAt = readOk ? Math.max(...counted.map((rep) => rep.repliedAt ?? 0)) : null;

  return {
    replicas,
    acks,
    writeOk,
    writeDoneAt,
    readSentAt,
    replies: answering.length,
    readOk,
    readDoneAt,
    readVersion,
    stale: writeOk && readOk && readVersion === 1,
  };
}

/** Share of trials in which a successful read after a successful write returned the old value. */
export function staleRate(config: QuorumConfig, trials = 400, seed = 1): { stale: number; counted: number } {
  let stale = 0;
  let counted = 0;
  for (let i = 0; i < trials; i++) {
    const t = trial(config, seed + i);
    if (t.writeOk && t.readOk) {
      counted++;
      if (t.stale) stale++;
    }
  }
  return { stale: counted ? stale / counted : 0, counted };
}

export function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let c = 1;
  for (let i = 1; i <= k; i++) c = (c * (n - k + i)) / i;
  return Math.round(c);
}

/** Probability that at least k of n independent replicas, each up with probability p, are up. */
export function atLeast(n: number, k: number, p: number): number {
  let sum = 0;
  for (let j = k; j <= n; j++) sum += choose(n, j) * p ** j * (1 - p) ** (n - j);
  return Math.min(1, sum);
}

/** Mean of the k-th fastest of n round trips (k = 1 is the fastest), by seeded Monte Carlo. */
export function meanKthFastest(n: number, medianMs: number, spread: number, trials = 2000, seed = 11): number[] {
  const next = rng(seed);
  const sums = new Array<number>(n).fill(0);
  const draw = new Array<number>(n);
  for (let t = 0; t < trials; t++) {
    for (let i = 0; i < n; i++) draw[i] = latency(next, medianMs, spread);
    draw.sort((a, b) => a - b);
    for (let i = 0; i < n; i++) sums[i] += draw[i];
  }
  return sums.map((s) => round(s / trials));
}

/** Every read quorum overlaps every write quorum exactly when R + W > N. */
export const overlaps = (n: number, r: number, w: number) => r + w > n;
