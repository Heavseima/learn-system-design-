import type { CaseStudyMeta, ExerciseMeta, LabMeta, SheetMeta } from "./types";

export const caseStudies: CaseStudyMeta[] = [
  { slug: "url-shortener", title: "A URL shortener", summary: "The warm-up: a read-heavy key-value service, sized and designed end to end.", minutes: 20, kind: "classic", prerequisites: ["foundations/capacity-estimation", "scaling/caching-strategies"] },
  { slug: "news-feed", title: "A social news feed", summary: "Fan-out on write against fan-out on read, and the hybrid every large feed ends up with.", minutes: 26, kind: "classic", prerequisites: ["scaling/caching-strategies", "distributed/queues-and-streams"] },
  { slug: "chat-messaging", title: "A chat and messaging service", summary: "Persistent connections, ordering, delivery receipts and offline sync for one-to-one and group chat.", minutes: 26, kind: "classic", prerequisites: ["foundations/realtime-transports", "distributed/delivery-and-idempotency"] },
  { slug: "ride-matching", title: "A ride-matching service", summary: "Geospatial indexing, a moving fleet and a matching loop that has to answer in seconds.", minutes: 25, kind: "classic", prerequisites: ["data/partitioning-and-sharding", "foundations/realtime-transports"] },
  { slug: "payments-ledger", title: "A payments ledger", summary: "Double-entry bookkeeping, idempotent money movement and reconciliation with a provider.", minutes: 27, kind: "classic", prerequisites: ["data/transactions-and-isolation", "distributed/delivery-and-idempotency"] },
  { slug: "video-streaming", title: "A video streaming service", summary: "Upload, transcoding pipeline, adaptive bitrate delivery and the CDN bill that dominates the cost.", minutes: 25, kind: "classic", prerequisites: ["data/object-storage", "scaling/cdn-and-edge"] },
  { slug: "notification-system", title: "A notification system", summary: "Multi-channel delivery with preferences, deduplication, rate limits and provider failover.", minutes: 22, kind: "classic", prerequisites: ["distributed/queues-and-streams", "distributed/rate-limiting-and-backpressure"] },
  { slug: "collaborative-editor", title: "A collaborative document editor", summary: "Concurrent edits with operational transforms or CRDTs, presence and durable history.", minutes: 26, kind: "classic", prerequisites: ["foundations/realtime-transports", "distributed/time-and-ordering"] },
  { slug: "metrics-platform", title: "A metrics and monitoring platform", summary: "High-cardinality time-series ingestion, downsampling, alert evaluation and query fan-out.", minutes: 25, kind: "classic", prerequisites: ["data/storage-engines", "reliability/observability"] },
  { slug: "rag-support-assistant", title: "A support assistant on your own documents", summary: "A retrieval-augmented assistant with permission-aware retrieval, citations, evals and a human handoff.", minutes: 27, kind: "ai", prerequisites: ["ai-systems/rag-pipelines", "ai-systems/evals-and-llm-observability"] },
  { slug: "llm-gateway", title: "A multi-tenant LLM gateway", summary: "One entry point for every model call: token-based rate limits, budgets, fallbacks, caching and audit.", minutes: 26, kind: "ai", prerequisites: ["ai-systems/model-gateway", "distributed/rate-limiting-and-backpressure"] },
  { slug: "agent-platform", title: "A platform for long-running agents", summary: "Queued agent runs with sandboxes, tool permissions, checkpoints, human approval and cost ceilings.", minutes: 28, kind: "ai", prerequisites: ["ai-systems/agents-and-tools", "distributed/durable-workflows"] },
];

export const labs: LabMeta[] = [
  { id: "capacity", title: "Capacity estimator", summary: "Turn users and usage into requests per second, storage, bandwidth and machine counts.", teaches: "How each assumption moves the final numbers, and which ones dominate." },
  { id: "load-balancer", title: "Load balancer", summary: "Send traffic at a pool of servers and compare routing algorithms as servers slow down or fail.", teaches: "Why round robin breaks with uneven servers and what least-connections and power of two choices fix." },
  { id: "consistent-hashing", title: "Consistent hashing ring", summary: "Add and remove nodes on a hash ring and watch how many keys move.", teaches: "Why virtual nodes smooth the load and how little data moves on a membership change." },
  { id: "cache", title: "Cache simulator", summary: "Replay a skewed workload through a cache and compare eviction policies, sizes and time to live.", teaches: "How hit ratio responds to size and skew, and what a stampede looks like when a hot key expires." },
  { id: "rate-limiter", title: "Rate limiter", summary: "Fire bursts at token bucket, leaky bucket, fixed window and sliding window limiters.", teaches: "Which limiter lets bursts through, which smooths them, and where fixed windows leak." },
  { id: "quorum", title: "Replication and quorums", summary: "Set N, R and W, partition the replicas and see which reads go stale and which writes fail.", teaches: "The exact trade between consistency, availability and latency in a quorum system." },
  { id: "queue", title: "Queue and backpressure", summary: "Run producers against consumers and watch lag, wait time and the dead-letter queue.", teaches: "Why utilisation near one explodes waiting time, and what bounded queues and shedding do." },
  { id: "tail-latency", title: "Tail latency and fan-out", summary: "Fan one request out to many backends and see how the slowest call sets the response time.", teaches: "How p99 compounds with fan-out and how hedged requests pull the tail back in." },
  { id: "availability", title: "Availability and error budget", summary: "Compose dependencies in series and parallel and convert nines into minutes of downtime.", teaches: "Why a chain is weaker than its weakest link and what redundancy really buys." },
  { id: "llm-cost", title: "LLM cost and latency", summary: "Model a workload's token spend and response time with caching, batching, routing and streaming.", teaches: "Which lever matters for your traffic shape, and what each one costs in complexity." },
];

export const exercises: ExerciseMeta[] = [
  { slug: "api-rate-limiter", title: "Design a rate limiter for a public API", summary: "Per-key and per-plan limits across many gateway nodes, with fair behaviour at the edges.", difficulty: "warm-up", minutes: 35 },
  { slug: "webhook-delivery", title: "Design a webhook delivery service", summary: "Reliable delivery to endpoints you do not control, with retries, signing and replay.", difficulty: "warm-up", minutes: 40 },
  { slug: "leaderboard", title: "Design a real-time leaderboard", summary: "Rank millions of players with frequent score updates and fast top-N and near-me queries.", difficulty: "warm-up", minutes: 35 },
  { slug: "job-scheduler", title: "Design a distributed job scheduler", summary: "Run cron-like and one-off jobs exactly once in effect, across failures and deploys.", difficulty: "standard", minutes: 45 },
  { slug: "file-sync", title: "Design a file sync service", summary: "Sync files across devices with chunking, deduplication, conflicts and offline edits.", difficulty: "standard", minutes: 50 },
  { slug: "flash-sale", title: "Design ticketing for a flash sale", summary: "Sell limited inventory under a traffic spike without overselling or falling over.", difficulty: "standard", minutes: 45 },
  { slug: "search-autocomplete", title: "Design search autocomplete", summary: "Suggest completions in tens of milliseconds, updated from fresh query data.", difficulty: "standard", minutes: 40 },
  { slug: "feature-flags", title: "Design a feature flag service", summary: "Evaluate flags on every request with near-zero latency and propagate changes in seconds.", difficulty: "standard", minutes: 40 },
  { slug: "audit-log", title: "Design a tamper-evident audit log", summary: "An append-only record of who did what, queryable by customers and trustworthy to auditors.", difficulty: "standard", minutes: 40 },
  { slug: "multi-tenant-database", title: "Design the data layer of a multi-tenant SaaS", summary: "Isolate tenants of wildly different sizes while keeping operations and cost under control.", difficulty: "stretch", minutes: 55 },
  { slug: "document-qa", title: "Design question answering over company documents", summary: "Answer questions with citations across millions of documents, respecting who may read what.", difficulty: "stretch", minutes: 55 },
  { slug: "spring-order-service", title: "Build an order service with Spring Boot", summary: "A REST service with validation, persistence, migrations, tests and a container image, built to a spec.", difficulty: "standard", minutes: 180 },
  { slug: "split-into-microservices", title: "Split a monolith into two services", summary: "Extract inventory from an order service and keep the two consistent with an outbox and events.", difficulty: "stretch", minutes: 240 },
  { slug: "containerize-and-compose", title: "Containerize a service and its dependencies", summary: "Write a production Dockerfile and a Compose file that brings up the service, Postgres and Redis.", difficulty: "warm-up", minutes: 90 },
  { slug: "pipeline-to-kubernetes", title: "Build a pipeline that deploys to Kubernetes", summary: "From a push to a running, probed and autoscaled deployment on a local cluster, with a rollback.", difficulty: "stretch", minutes: 240 },
  { slug: "code-review-agent", title: "Design an AI code review agent", summary: "Review every pull request with an agent that reads the repository, within cost and time limits.", difficulty: "stretch", minutes: 55 },
];

export const sheets: SheetMeta[] = [
  { slug: "numbers-to-know", title: "Numbers to know", summary: "Latency, size and throughput figures worth memorising, with their sources and the year they hold for." },
  { slug: "estimation-formulas", title: "Estimation formulas", summary: "The dozen formulas behind every back-of-envelope estimate, each with a worked example." },
  { slug: "datastore-chooser", title: "Datastore chooser", summary: "Access pattern to store type, with the failure mode you sign up for in each case." },
  { slug: "failure-modes", title: "Failure mode catalogue", summary: "How distributed systems actually break, what each failure looks like in telemetry, and the standard fix." },
  { slug: "design-review-checklist", title: "Design review checklist", summary: "The questions a senior reviewer asks of any design, grouped by concern." },
  { slug: "spring-boot-cheatsheet", title: "Spring Boot cheat sheet", summary: "The annotations, properties and test slices you reach for most, with what each one actually does." },
  { slug: "docker-and-kubectl-cheatsheet", title: "Docker and kubectl cheat sheet", summary: "The commands for building, running, inspecting and debugging containers and cluster workloads." },
  { slug: "llm-system-checklist", title: "LLM system checklist", summary: "What to verify before an LLM feature ships: evals, limits, fallbacks, injection boundaries and cost ceilings." },
];

export const getCaseStudy = (slug: string) => caseStudies.find((c) => c.slug === slug);
export const getLab = (id: string) => labs.find((l) => l.id === id);
export const getExercise = (slug: string) => exercises.find((e) => e.slug === slug);
export const getSheet = (slug: string) => sheets.find((s) => s.slug === slug);
