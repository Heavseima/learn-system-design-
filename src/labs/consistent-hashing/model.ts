/**
 * Consistent hashing on a 32-bit ring, with virtual nodes, compared against
 * hash(key) mod N. Keys and node tokens are hashed with MurmurHash3 (x86,
 * 32-bit), which spreads short, similar strings such as "key-17" and
 * "key-18" evenly over the ring.
 */

const encoder = new TextEncoder();

/** MurmurHash3 x86 32-bit over the UTF-8 bytes of a string. */
export function murmur3(text: string, seed = 0): number {
  const data = encoder.encode(text);
  const c1 = 0xcc9e2d51;
  const c2 = 0x1b873593;
  let h = seed >>> 0;
  const blocks = data.length >> 2;
  for (let i = 0; i < blocks; i++) {
    const o = i * 4;
    let k = data[o] | (data[o + 1] << 8) | (data[o + 2] << 16) | (data[o + 3] << 24);
    k = Math.imul(k, c1);
    k = (k << 15) | (k >>> 17);
    k = Math.imul(k, c2);
    h ^= k;
    h = (h << 13) | (h >>> 19);
    h = (Math.imul(h, 5) + 0xe6546b64) | 0;
  }
  const tail = blocks * 4;
  let k = 0;
  switch (data.length & 3) {
    case 3:
      k ^= data[tail + 2] << 16;
    // falls through
    case 2:
      k ^= data[tail + 1] << 8;
    // falls through
    case 1:
      k ^= data[tail];
      k = Math.imul(k, c1);
      k = (k << 15) | (k >>> 17);
      k = Math.imul(k, c2);
      h ^= k;
  }
  h ^= data.length;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export const RING = 2 ** 32;

export interface Token {
  position: number;
  node: string;
  replica: number;
}

/** Every node contributes `vnodes` tokens, hashed from "<node>#<i>". Sorted by position. */
export function buildRing(nodes: string[], vnodes: number): Token[] {
  const tokens: Token[] = [];
  for (const node of nodes) for (let i = 0; i < vnodes; i++) tokens.push({ position: murmur3(`${node}#${i}`), node, replica: i });
  // Ties are astronomically rare, but break them by name so the ring is a pure function of its members.
  tokens.sort((a, b) => a.position - b.position || (a.node < b.node ? -1 : a.node > b.node ? 1 : a.replica - b.replica));
  return tokens;
}

/** The owner is the first token clockwise from the key's position, wrapping past the top. */
export function ownerOnRing(ring: Token[], position: number): string {
  let lo = 0;
  let hi = ring.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (ring[mid].position < position) lo = mid + 1;
    else hi = mid;
  }
  return ring[lo === ring.length ? 0 : lo].node;
}

export function ownerByModulo(nodes: string[], position: number): string {
  return nodes[position % nodes.length];
}

export const keyName = (i: number) => `key-${i}`;

export function keyPositions(count: number): Uint32Array {
  const out = new Uint32Array(count);
  for (let i = 0; i < count; i++) out[i] = murmur3(keyName(i));
  return out;
}

export interface Spread {
  counts: Map<string, number>;
  mean: number;
  max: number;
  min: number;
  /** max / mean: 1.0 is perfectly even. */
  peakToMean: number;
  /** Standard deviation / mean. */
  cv: number;
}

export function spread(nodes: string[], owners: string[]): Spread {
  const counts = new Map<string, number>(nodes.map((n) => [n, 0]));
  for (const o of owners) counts.set(o, (counts.get(o) ?? 0) + 1);
  const values = [...counts.values()];
  const mean = owners.length / Math.max(1, nodes.length);
  const max = Math.max(0, ...values);
  const min = values.length ? Math.min(...values) : 0;
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / Math.max(1, values.length);
  return { counts, mean, max, min, peakToMean: mean > 0 ? max / mean : 0, cv: mean > 0 ? Math.sqrt(variance) / mean : 0 };
}

export interface Change {
  before: string[];
  after: string[];
  /** Keys whose owner changed on the ring. */
  movedRing: number;
  /** Keys whose owner changed under hash mod N. */
  movedModulo: number;
  /** Per key: did it move on the ring? Same order as the key positions. */
  movedMask: Uint8Array;
  /** The share the arithmetic predicts for the ring: the new node's share on add, the removed node's on remove. */
  expectedRingShare: number;
}

export function compare(before: string[], after: string[], vnodes: number, keys: Uint32Array): Change {
  const r0 = buildRing(before, vnodes);
  const r1 = buildRing(after, vnodes);
  const movedMask = new Uint8Array(keys.length);
  let movedRing = 0;
  let movedModulo = 0;
  for (let i = 0; i < keys.length; i++) {
    const p = keys[i];
    if (ownerOnRing(r0, p) !== ownerOnRing(r1, p)) {
      movedMask[i] = 1;
      movedRing++;
    }
    if (ownerByModulo(before, p) !== ownerByModulo(after, p)) movedModulo++;
  }
  const added = after.filter((n) => !before.includes(n)).length;
  const removed = before.filter((n) => !after.includes(n)).length;
  const expectedRingShare = added > 0 ? added / after.length : removed > 0 ? removed / before.length : 0;
  return { before, after, movedRing, movedModulo, movedMask, expectedRingShare };
}

export interface Model {
  ring: Token[];
  owners: string[];
  spread: Spread;
}

export function assign(nodes: string[], vnodes: number, keys: Uint32Array): Model {
  const ring = buildRing(nodes, vnodes);
  const owners = Array.from(keys, (p) => ownerOnRing(ring, p));
  return { ring, owners, spread: spread(nodes, owners) };
}

export const VNODE_SWEEP = [1, 2, 5, 10, 20, 50, 100, 200];

/** Load imbalance (max over mean) as virtual nodes increase, for the current members and keys. */
export function sweep(nodes: string[], keys: Uint32Array, steps = VNODE_SWEEP) {
  return steps.map((v) => ({ vnodes: v, peakToMean: assign(nodes, v, keys).spread.peakToMean }));
}

/** Fraction of the ring each node owns: exact arc lengths, independent of the key sample. */
export function arcShares(ring: Token[]): Map<string, number> {
  const shares = new Map<string, number>();
  for (let i = 0; i < ring.length; i++) {
    const prev = i === 0 ? ring[ring.length - 1].position - RING : ring[i - 1].position;
    shares.set(ring[i].node, (shares.get(ring[i].node) ?? 0) + (ring[i].position - prev) / RING);
  }
  return shares;
}

export function nodeName(i: number) {
  return `node-${i + 1}`;
}
