import type { ArchDiagramProps, SequenceDiagramProps } from "@/components/diagram/types";
import type { QuizQuestion } from "@/components/lesson/client";

/**
 * Product content shown on the landing page. Plain data, so server and client
 * components can both import it. The lesson excerpts are verbatim from
 * content/lessons/scaling/caching-strategies.mdx; keep them in step with it.
 */

/** The hero drawing: a read path through a cache and a read replica. */
export const heroDrawing: ArchDiagramProps = {
  title: "Product reads through Redis, writes to the primary",
  nodes: [
    { id: "client", label: "Client", kind: "client", col: 1, row: 1 },
    { id: "lb", label: "Load balancer", kind: "balancer", col: 1, row: 2, note: "L7" },
    { id: "api", label: "Product API", kind: "service", col: 2, row: 2 },
    { id: "cache", label: "Redis", kind: "cache", col: 3, row: 1, note: "TTL 300 s" },
    { id: "primary", label: "Postgres primary", kind: "database", col: 2, row: 3 },
    { id: "replica", label: "Read replica", kind: "database", col: 3, row: 3 },
  ],
  edges: [
    { from: "client", to: "lb", label: "HTTPS", both: true },
    { from: "lb", to: "api", label: "HTTP", both: true },
    { from: "api", to: "cache", label: "get, set, del", via: "v", both: true },
    { from: "api", to: "primary", label: "write", both: true },
    { from: "api", to: "replica", label: "read", both: true },
    { from: "primary", to: "replica", label: "WAL", style: "async" },
  ],
  steps: [
    {
      title: "Cache hit",
      text: "The load balancer picks a healthy instance. Redis holds the key, so the answer returns in about half a millisecond and Postgres is never asked.",
      path: ["client", "lb", "api", "cache"],
    },
    {
      title: "Cache miss",
      text: "Redis has no entry. The API reads the row from a replica, stores it in Redis with a 300 s TTL and returns it, paying for both hops.",
      path: ["client", "lb", "api", "cache", "api", "replica", "api", "cache"],
    },
    {
      title: "Write",
      text: "The API commits to the primary, then deletes the key instead of overwriting it, so two racing writers cannot leave the older value cached.",
      path: ["client", "lb", "api", "primary", "api", "cache"],
    },
    {
      title: "Replica lag",
      text: "Replication is asynchronous. A miss that reads the replica before it applies a write caches the old row for the full TTL.",
      path: ["primary", "replica", "api", "cache"],
    },
  ],
};

/**
 * The same drawing two columns wide for phones, so it fits a 375px screen at a
 * readable scale. Notes that would sit on a vertical edge are dropped here.
 */
export const heroDrawingNarrow: ArchDiagramProps = {
  ...heroDrawing,
  nodes: [
    { id: "client", label: "Client", kind: "client", col: 1, row: 1 },
    { id: "lb", label: "Load balancer", kind: "balancer", col: 1, row: 2 },
    { id: "api", label: "Product API", kind: "service", col: 1, row: 3 },
    { id: "cache", label: "Redis", kind: "cache", col: 2, row: 1 },
    { id: "primary", label: "Postgres primary", kind: "database", col: 1, row: 4 },
    { id: "replica", label: "Read replica", kind: "database", col: 2, row: 4 },
  ],
  edges: heroDrawing.edges.map((edge) => (edge.from === "api" && edge.to === "cache" ? { ...edge, via: "h" } : edge)),
};

export const lessonRef = { track: "scaling", slug: "caching-strategies" } as const;

export const lessonSequence: SequenceDiagramProps = {
  title: "A stale value written after the invalidation",
  actors: ["Reader", "Writer", "Cache", "Database"],
  messages: [
    { from: "Reader", to: "Cache", label: "get product:42" },
    { from: "Cache", to: "Reader", label: "miss", kind: "reply" },
    { from: "Reader", to: "Database", label: "select price" },
    { from: "Database", to: "Reader", label: "10", kind: "reply" },
    { from: "Writer", to: "Database", label: "update price = 12" },
    { from: "Writer", to: "Cache", label: "del product:42" },
    { from: "Reader", to: "Cache", label: "set product:42 = 10" },
    { note: "The cache now says 10 until the TTL fires. The database says 12." },
  ],
  caption: "The reader loaded the old row before the write and stored it after the delete.",
};

export const lessonPolicies: { policy: string; how: string; staleness: string; cost: string }[] = [
  { policy: "Cache-aside", how: "App reads cache, loads on miss, deletes on write", staleness: "Until TTL, if an invalidation is missed", cost: "First read after every expiry is slow" },
  { policy: "Read-through", how: "Same reads, but the cache library loads on miss", staleness: "Same as cache-aside", cost: "Loader logic lives in the cache layer" },
  { policy: "Write-through", how: "Every write goes to cache and database together", staleness: "Near zero for keys written through it", cost: "Slower writes, cache fills with data nobody reads" },
  { policy: "Write-behind", how: "Write to cache, flush to database asynchronously", staleness: "None in the cache; the database lags", cost: "A cache crash loses acknowledged writes" },
  { policy: "Refresh-ahead", how: "Reload hot keys shortly before they expire", staleness: "Low for hot keys", cost: "Wasted work on keys that will not be read again" },
];

export const lessonFailures: { name: string; text: string }[] = [
  { name: "Stampede", text: "A hot key expires and every request in flight misses at once." },
  { name: "Synchronised expiry", text: "Keys loaded together expire together, for example after a deploy that warmed the cache." },
  { name: "Penetration", text: "Requests for ids that do not exist miss the cache every time and always reach the database." },
  { name: "Hot key", text: "One key takes so much traffic that the single cache shard holding it saturates." },
  { name: "Cold start", text: "A restarted or resized cache is empty, so the database takes full read load." },
  { name: "Silent staleness", text: "A key with no TTL and a writer that forgot to invalidate is wrong forever." },
];

export const lessonChecklist: string[] = [
  "The data's tolerance for staleness is written down, and the TTL is derived from it.",
  "Every key has a TTL with jitter.",
  "Writes update the database first, then delete the key.",
  "Every writer invalidates, including batch jobs and admin tools, or invalidation comes from the change log.",
  "The eviction policy is set explicitly and evictions are alerted on.",
  "Hot keys are protected by request coalescing or stale-while-revalidate.",
  "Missing ids are cached as negatives with a short TTL.",
  "Hit ratio, latency and memory are on a dashboard, per key prefix.",
  "You know what happens to the database when the cache is empty, and you have tested it.",
];

export const lessonQuestion: QuizQuestion = {
  q: "A key read 3,000 times a second takes 300 ms to rebuild. It expires. With no protection, roughly how many rebuilds start?",
  options: ["1", "About 30", "About 900", "3,000 every second, indefinitely"],
  answer: 2,
  why: "Every request arriving during the 300 ms rebuild window misses: 3,000 per second for 0.3 s is about 900 identical queries. Request coalescing reduces that to one per instance.",
};

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];

/** A count as a word up to twenty, as a numeral past it. */
export const countWord = (n: number, capital = false) => {
  const word = WORDS[n] ?? String(n);
  return capital ? word[0].toUpperCase() + word.slice(1) : word;
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2026-12" as "December 2026". */
export function monthName(reviewed: string) {
  const [year, month] = reviewed.split("-").map(Number);
  return MONTHS[month - 1] ? `${MONTHS[month - 1]} ${year}` : reviewed;
}
