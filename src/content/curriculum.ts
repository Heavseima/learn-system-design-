import type { LearningPath, LessonMeta, PathId, Track, TrackId } from "./types";

export const paths: LearningPath[] = [
  {
    id: "system-design",
    title: "System design",
    summary: "How production systems are sized, structured and kept running, from a first estimate to LLM and agent systems.",
    anatomy: "design",
  },
  {
    id: "spring-boot",
    title: "Backend with Spring Boot",
    summary: "Build Java services the way teams ship them: from the first controller to secured, observable microservices.",
    anatomy: "build",
  },
  {
    id: "devops",
    title: "DevOps and delivery",
    summary: "Take a service from a commit to a running, monitored deployment: containers, pipelines, Kubernetes and infrastructure as code.",
    anatomy: "build",
  },
];

/**
 * The curriculum register. Every lesson slug is fixed here first; the MDX file
 * at content/lessons/<track>/<slug>.mdx is written against it.
 */
export const tracks: Track[] = [
  {
    id: "foundations",
    path: "system-design",
    number: "01",
    title: "Foundations and estimation",
    summary:
      "Turn a vague ask into requirements, numbers and an interface before you draw a single box.",
    lessons: [
      { slug: "requirements-to-design", title: "From requirements to a design", summary: "Run the loop that turns a product ask into functional needs, quality targets and a first architecture.", minutes: 14, level: "core" },
      { slug: "latency-and-throughput", title: "Latency, throughput and the numbers that matter", summary: "Read percentiles correctly and carry the handful of latency figures every design decision leans on.", minutes: 15, level: "core", labs: ["tail-latency"] },
      { slug: "capacity-estimation", title: "Back-of-envelope capacity estimation", summary: "Size requests per second, storage, bandwidth and machine counts in five minutes, with stated assumptions.", minutes: 16, level: "core", labs: ["capacity"] },
      { slug: "availability-math", title: "Availability and failure math", summary: "Compute what a chain of dependencies can promise and where redundancy actually buys nines.", minutes: 14, level: "core", labs: ["availability"] },
      { slug: "network-path", title: "The network path: DNS, TCP, TLS, HTTP/2 and HTTP/3", summary: "Trace one request from a browser to your service and name where the time and the failures come from.", minutes: 17, level: "core" },
      { slug: "api-design", title: "API design: REST, gRPC, GraphQL and webhooks", summary: "Choose an interface style and get pagination, idempotency, versioning and errors right the first time.", minutes: 18, level: "core" },
      { slug: "realtime-transports", title: "Polling, SSE and WebSockets", summary: "Pick the cheapest transport that meets a real-time requirement, and know what each costs to operate.", minutes: 13, level: "core" },
      { slug: "design-docs", title: "Design docs and defending trade-offs", summary: "Write a design doc and decision record that a reviewer can attack, and that still reads true a year later.", minutes: 12, level: "core" },
    ],
  },
  {
    id: "data",
    path: "system-design",
    number: "02",
    title: "Data storage and modelling",
    summary:
      "What a database does on disk and across machines, so you can pick one and predict how it fails.",
    lessons: [
      { slug: "storage-engines", title: "Storage engines: B-trees and LSM trees", summary: "Explain how the two dominant engines write and read, and which workloads each one punishes.", minutes: 17, level: "core" },
      { slug: "schema-and-indexes", title: "Schema design and indexes that survive growth", summary: "Model a relational schema and choose indexes from the queries, then read a query plan to check.", minutes: 18, level: "core" },
      { slug: "transactions-and-isolation", title: "Transactions and isolation levels", summary: "Name the anomaly each isolation level allows and choose the weakest level that keeps your invariant.", minutes: 18, level: "core" },
      { slug: "replication", title: "Replication: leaders, followers and lag", summary: "Design around replication lag, failover and split brain, and know what your backups can actually restore.", minutes: 19, level: "core" },
      { slug: "partitioning-and-sharding", title: "Partitioning and sharding", summary: "Choose a partition key, spot hot partitions early and plan a resharding you can survive.", minutes: 18, level: "core", labs: ["consistent-hashing"] },
      { slug: "consistency-models", title: "Consistency models, CAP and PACELC", summary: "State precisely what a system guarantees under partition and under normal operation, in product terms.", minutes: 16, level: "advanced", labs: ["quorum"] },
      { slug: "choosing-a-datastore", title: "Choosing a datastore", summary: "Match access patterns to relational, document, key-value, wide-column, graph, time-series, search and vector stores.", minutes: 17, level: "core" },
      { slug: "object-storage", title: "Object storage and large files", summary: "Move uploads, downloads and media through object storage with presigned URLs and multipart transfers.", minutes: 13, level: "core" },
      { slug: "search-analytics-cdc", title: "Search, analytics and change data capture", summary: "Feed search indexes and analytical stores from the system of record without dual writes.", minutes: 18, level: "advanced" },
    ],
  },
  {
    id: "scaling",
    path: "system-design",
    number: "03",
    title: "Scaling and performance",
    summary:
      "The order in which real systems scale, and the measurements that tell you which step is next.",
    lessons: [
      { slug: "stateless-services", title: "Stateless services and horizontal scale", summary: "Move state out of the process so any instance can serve any request, and know what that costs.", minutes: 13, level: "core" },
      { slug: "load-testing-and-profiling", title: "Load testing and finding the bottleneck", summary: "Run a load test that answers a question, and locate the saturated resource before changing code.", minutes: 15, level: "core" },
      { slug: "load-balancing", title: "Load balancing", summary: "Choose between layer 4 and layer 7, pick an algorithm, and design health checks that do not cause outages.", minutes: 16, level: "core", labs: ["load-balancer"] },
      { slug: "caching-strategies", title: "Caching strategies, invalidation and stampedes", summary: "Place a cache, choose a write policy and keep it from serving stale data or collapsing under a miss storm.", minutes: 19, level: "core", labs: ["cache"] },
      { slug: "cdn-and-edge", title: "CDNs and the edge", summary: "Decide what to serve from the edge, set cache headers that mean what you intend, and purge safely.", minutes: 14, level: "core" },
      { slug: "scaling-the-database", title: "Scaling the database, in order", summary: "Apply the cheap steps first: indexes, pooling, replicas and caches, long before you shard.", minutes: 17, level: "core" },
      { slug: "autoscaling-and-serverless", title: "Autoscaling, serverless and scale to zero", summary: "Pick scaling signals that lead load rather than lag it, and price cold starts into the design.", minutes: 15, level: "core" },
      { slug: "tail-latency", title: "Tail latency and fan-out", summary: "Predict how p99 grows when one request fans out to many backends, and apply the fixes that work.", minutes: 15, level: "advanced", labs: ["tail-latency"] },
    ],
  },
  {
    id: "distributed",
    path: "system-design",
    number: "04",
    title: "Distributed systems and async",
    summary:
      "Messages get lost, duplicated and reordered. These are the patterns that make that survivable.",
    lessons: [
      { slug: "queues-and-streams", title: "Queues and streams", summary: "Choose between a work queue and a replayable log, and size consumers so lag does not grow without bound.", minutes: 17, level: "core", labs: ["queue"] },
      { slug: "delivery-and-idempotency", title: "Delivery semantics and idempotency", summary: "Design every consumer and every write endpoint to be safe when the same message arrives twice.", minutes: 16, level: "core" },
      { slug: "rate-limiting-and-backpressure", title: "Rate limiting, load shedding and backpressure", summary: "Protect a service from its callers with the right limiter, and fail early instead of failing slow.", minutes: 17, level: "core", labs: ["rate-limiter", "queue"] },
      { slug: "outbox-and-sagas", title: "The outbox pattern and sagas", summary: "Keep a database and a message broker consistent, and coordinate multi-service work without two-phase commit.", minutes: 18, level: "advanced" },
      { slug: "durable-workflows", title: "Durable execution and workflow engines", summary: "Model long-running business processes as code that survives crashes, deploys and week-long waits.", minutes: 16, level: "advanced" },
      { slug: "time-and-ordering", title: "Time, clocks and ordering", summary: "Stop trusting wall clocks for ordering and use the right logical or hybrid clock for the job.", minutes: 18, level: "advanced" },
      { slug: "consensus-and-coordination", title: "Consensus, leader election and locks", summary: "Use leases, fencing tokens and a consensus store correctly, and know when you do not need them.", minutes: 18, level: "advanced" },
      { slug: "event-driven-architecture", title: "Event-driven architecture, and when not to", summary: "Design events, schemas and read models that evolve, know where stream processing fits, and recognise when a plain call is the better tool.", minutes: 20, level: "advanced" },
    ],
  },
  {
    id: "reliability",
    path: "system-design",
    number: "05",
    title: "Reliability and operations",
    summary:
      "Running the system is part of the design: targets, failure handling, deploys, migrations and cost.",
    lessons: [
      { slug: "slos-and-error-budgets", title: "SLOs and error budgets", summary: "Define a service level objective users would recognise and use its budget to decide what ships.", minutes: 17, level: "core", labs: ["availability"] },
      { slug: "timeouts-retries-breakers", title: "Timeouts, retries and circuit breakers", summary: "Set deadlines and retry budgets so a slow dependency degrades one feature instead of the whole site.", minutes: 17, level: "core" },
      { slug: "observability", title: "Observability: metrics, logs and traces", summary: "Instrument a service so an unfamiliar failure can be explained from telemetry, using OpenTelemetry.", minutes: 17, level: "core" },
      { slug: "safe-deploys", title: "Safe deploys and progressive delivery", summary: "Ship with canaries, feature flags and automatic rollback, and separate deploy from release.", minutes: 17, level: "core" },
      { slug: "zero-downtime-migrations", title: "Zero-downtime schema and data migrations", summary: "Change a live schema with expand and contract, backfill safely, and keep every step reversible.", minutes: 17, level: "core" },
      { slug: "incident-response", title: "Incidents, on-call and postmortems", summary: "Run an incident with clear roles, write a postmortem that changes the system, and rehearse with game days before the real one.", minutes: 17, level: "core" },
      { slug: "multi-region-and-dr", title: "Multi-region and disaster recovery", summary: "Choose a recovery point and recovery time you can afford, then pick the topology that meets them.", minutes: 18, level: "advanced" },
      { slug: "cost-engineering", title: "Cost as a design constraint", summary: "Estimate unit cost per request and per tenant, and find the line items that dominate a cloud bill.", minutes: 15, level: "core" },
    ],
  },
  {
    id: "security",
    path: "system-design",
    number: "06",
    title: "Security and multi-tenancy",
    summary:
      "Identity, access, isolation and data handling, designed in rather than bolted on.",
    lessons: [
      { slug: "authentication", title: "Authentication: sessions, tokens, OAuth and passkeys", summary: "Choose between server sessions and tokens, wire OAuth 2 and OpenID Connect without the classic mistakes, and decide what to buy.", minutes: 20, level: "core" },
      { slug: "authorization", title: "Authorization: roles, attributes and relationships", summary: "Model permissions with RBAC, ABAC or relationship-based access for people, services and agents, and enforce them in one place.", minutes: 18, level: "core" },
      { slug: "multi-tenancy", title: "Multi-tenant isolation", summary: "Pick pooled, bridged or siloed tenancy per layer and contain noisy neighbours and cross-tenant leaks.", minutes: 17, level: "core" },
      { slug: "secrets-and-encryption", title: "Secrets, keys and encryption", summary: "Handle secrets, key rotation, envelope encryption and service-to-service TLS the way auditors expect.", minutes: 15, level: "core" },
      { slug: "threat-modeling-and-abuse", title: "Threat modelling and abuse resistance", summary: "Threat-model a design in an hour and plan for bots, scraping, credential stuffing and volumetric attacks.", minutes: 15, level: "core" },
      { slug: "privacy-and-data-lifecycle", title: "Privacy, retention and audit", summary: "Design deletion, retention, residency and audit logging so compliance is a property of the system.", minutes: 14, level: "core" },
    ],
  },
  {
    id: "ai-systems",
    path: "system-design",
    number: "07",
    title: "AI systems design",
    summary:
      "LLM applications are distributed systems with a slow, costly, non-deterministic dependency. Design them like one.",
    lessons: [
      { slug: "llm-app-architecture", title: "Anatomy of an LLM application", summary: "Lay out the request path of a production LLM feature and name what is different from a normal service.", minutes: 16, level: "core", labs: ["llm-cost"] },
      { slug: "evals-and-llm-observability", title: "Evals and observability for LLM systems", summary: "Build an eval set and tracing so a prompt or model change is a measured release, not a guess.", minutes: 18, level: "core" },
      { slug: "model-gateway", title: "Model gateways, routing and fallbacks", summary: "Put one gateway in front of every model call for routing, quotas, fallbacks, logging and key isolation.", minutes: 16, level: "core" },
      { slug: "rag-pipelines", title: "Retrieval-augmented generation, end to end", summary: "Build ingestion, chunking, retrieval and reranking as a pipeline you can measure stage by stage, and know when to let the model drive the search.", minutes: 20, level: "core" },
      { slug: "vector-search", title: "Embeddings and vector search", summary: "Choose an index, a distance metric and a filtering strategy, and know when Postgres is enough.", minutes: 17, level: "core" },
      { slug: "llm-security", title: "Prompt injection, guardrails and data boundaries", summary: "Treat model input and output as untrusted and contain what an injected instruction can reach.", minutes: 17, level: "core" },
      { slug: "agents-and-tools", title: "Agents, tool use and MCP", summary: "Design an agent loop with bounded steps, typed tools and permissions, using the Model Context Protocol.", minutes: 20, level: "core" },
      { slug: "durable-agents-and-memory", title: "Long-running agents: state, memory and context", summary: "Keep an agent correct across hours, crashes and context limits with checkpoints and deliberate memory.", minutes: 18, level: "advanced" },
      { slug: "llm-cost-and-latency", title: "Cost and latency: caching, batching and streaming", summary: "Cut token spend and time to first token with prompt caching, batching, routing and streaming.", minutes: 17, level: "core", labs: ["llm-cost"] },
      { slug: "inference-serving", title: "Serving models yourself", summary: "Size GPU capacity, batch requests and autoscale an inference fleet, and decide when hosting pays off.", minutes: 18, level: "advanced" },
      { slug: "feedback-and-adaptation", title: "Feedback loops: prompting, retrieval or fine-tuning", summary: "Collect usable feedback and choose between prompt changes, better retrieval and fine-tuning.", minutes: 15, level: "advanced" },
    ],
  },
  {
    id: "spring-core",
    path: "spring-boot",
    number: "08",
    title: "Spring Boot fundamentals",
    summary:
      "What the framework does for you and how to build, configure and test a service with it.",
    lessons: [
      { slug: "how-spring-boot-works", title: "How Spring Boot works", summary: "Explain what the container, auto-configuration and starters do, so the framework stops being magic.", minutes: 15, level: "core" },
      { slug: "rest-controllers", title: "Building REST APIs with Spring MVC", summary: "Write controllers, map requests to DTOs and return correct status codes and bodies.", minutes: 17, level: "core" },
      { slug: "project-setup-and-structure", title: "Structuring a growing project", summary: "Create a project with Maven or Gradle and lay out packages so the codebase stays navigable as it grows.", minutes: 14, level: "core" },
      { slug: "dependency-injection", title: "Beans and dependency injection", summary: "Wire components with constructor injection and reason about scopes, lifecycle and configuration classes.", minutes: 16, level: "core" },
      { slug: "configuration-and-profiles", title: "Configuration, profiles and secrets", summary: "Bind typed configuration, switch behaviour per environment and keep secrets out of the repository.", minutes: 14, level: "core" },
      { slug: "validation-and-error-handling", title: "Validation and error handling", summary: "Validate input with Bean Validation and return consistent problem responses from one place.", minutes: 15, level: "core" },
      { slug: "testing-spring-applications", title: "Testing Spring applications", summary: "Choose between unit, slice and full-context tests, and use Testcontainers for real dependencies.", minutes: 18, level: "core" },
    ],
  },
  {
    id: "spring-data",
    path: "spring-boot",
    number: "09",
    title: "Persistence with Spring",
    summary:
      "JPA, transactions and migrations, and the performance traps that come with them.",
    lessons: [
      { slug: "jpa-and-repositories", title: "JPA, Hibernate and repositories", summary: "Map entities, use Spring Data repositories and understand the persistence context behind them.", minutes: 17, level: "core" },
      { slug: "database-migrations", title: "Database migrations with Flyway", summary: "Version the schema alongside the code and ship changes that are safe to roll forward.", minutes: 18, level: "core" },
      { slug: "relationships-and-fetching", title: "Relationships, fetching and the N+1 problem", summary: "Model associations and control what gets loaded, so one endpoint does not issue hundreds of queries.", minutes: 17, level: "core" },
      { slug: "transactions-in-spring", title: "Transactions in Spring", summary: "Use @Transactional correctly: boundaries, propagation, rollback rules, optimistic locking and the proxy pitfalls, with tests against a real Postgres.", minutes: 21, level: "core" },
      { slug: "queries-and-projections", title: "Queries, projections and pagination", summary: "Go beyond derived queries with JPQL, projections, specifications and keyset pagination.", minutes: 16, level: "core" },
      { slug: "caching-with-redis", title: "Caching with Spring and Redis", summary: "Add the cache abstraction and Redis to a service without serving stale or inconsistent data.", minutes: 15, level: "core" },
      { slug: "connection-pools-and-performance", title: "Connection pools and database performance", summary: "Size HikariCP, batch writes and find slow queries before your users do.", minutes: 15, level: "advanced" },
    ],
  },
  {
    id: "spring-production",
    path: "spring-boot",
    number: "10",
    title: "Production-ready Spring services",
    summary:
      "Security, observability, resilience and packaging: what separates a demo from a service on call.",
    lessons: [
      { slug: "spring-security-fundamentals", title: "Spring Security fundamentals", summary: "Follow a request through the security filter chain and configure authentication and authorization rules.", minutes: 18, level: "core" },
      { slug: "jwt-and-oauth2", title: "JWT and OAuth 2 resource servers", summary: "Protect an API with OAuth 2 and OpenID Connect tokens and validate them correctly.", minutes: 17, level: "core" },
      { slug: "actuator-and-observability", title: "Actuator, metrics and tracing", summary: "Expose health, metrics and traces with Actuator, Micrometer and OpenTelemetry.", minutes: 20, level: "core" },
      { slug: "async-scheduling-and-messaging", title: "Async work, scheduling and messaging", summary: "Run background work with executors, schedulers and message listeners without losing tasks.", minutes: 17, level: "core" },
      { slug: "http-clients-and-resilience", title: "HTTP clients and resilience", summary: "Call other services with timeouts, retries and circuit breakers using RestClient and Resilience4j.", minutes: 16, level: "core" },
      { slug: "virtual-threads-and-performance", title: "Virtual threads and performance tuning", summary: "Decide between platform threads, virtual threads and reactive code, and tune a service under load.", minutes: 17, level: "advanced" },
      { slug: "packaging-and-containers", title: "Packaging Spring Boot for containers", summary: "Build small, fast-starting images with layered jars, buildpacks and sensible JVM settings.", minutes: 15, level: "core" },
    ],
  },
  {
    id: "spring-microservices",
    path: "spring-boot",
    number: "11",
    title: "Microservices with Spring",
    summary:
      "When to split a system, and how to make the pieces talk, stay consistent and stay debuggable.",
    lessons: [
      { slug: "monolith-to-microservices", title: "From monolith to microservices", summary: "Decide whether to split at all, find service boundaries and use a modular monolith as the first step.", minutes: 17, level: "core" },
      { slug: "service-communication", title: "Service-to-service communication", summary: "Choose between REST, gRPC and messaging, and write clients with declarative HTTP interfaces.", minutes: 16, level: "core" },
      { slug: "gateway-discovery-and-config", title: "API gateway, discovery and configuration", summary: "Route traffic with Spring Cloud Gateway and decide what discovery and central config you really need.", minutes: 17, level: "core" },
      { slug: "data-consistency-across-services", title: "Data consistency across services", summary: "Give each service its own data and keep them consistent with the outbox pattern and sagas.", minutes: 18, level: "advanced" },
      { slug: "event-driven-with-kafka", title: "Event-driven services with Kafka", summary: "Produce and consume events with Spring Kafka, including retries, dead-letter topics and schema evolution.", minutes: 21, level: "advanced" },
      { slug: "securing-microservices", title: "Securing service-to-service calls", summary: "Propagate identity between services with token relay, client credentials and mutual TLS.", minutes: 15, level: "advanced" },
      { slug: "testing-microservices", title: "Testing microservices", summary: "Combine contract tests, Testcontainers and a small end-to-end suite so services can deploy independently.", minutes: 16, level: "core" },
      { slug: "operating-microservices", title: "Running Spring microservices on Kubernetes", summary: "Configure probes, graceful shutdown, configuration and tracing so services behave well in a cluster.", minutes: 17, level: "advanced" },
    ],
  },
  {
    id: "containers",
    path: "devops",
    number: "12",
    title: "Linux, containers and Docker",
    summary:
      "What a container really is, and how to build images that are small, reproducible and safe.",
    lessons: [
      { slug: "linux-for-backend-engineers", title: "Linux for backend engineers", summary: "Inspect processes, files, ports and resource use on a server with the commands you will use every week.", minutes: 16, level: "core" },
      { slug: "how-containers-work", title: "How containers work", summary: "Explain images, layers, namespaces and cgroups, and what separates a container from a virtual machine.", minutes: 15, level: "core" },
      { slug: "writing-dockerfiles", title: "Writing good Dockerfiles", summary: "Write multi-stage Dockerfiles that build fast, cache well and produce small images.", minutes: 17, level: "core" },
      { slug: "docker-compose", title: "Local environments with Docker Compose", summary: "Run a service with its database, cache and broker locally with one reproducible command.", minutes: 14, level: "core" },
      { slug: "container-networking-and-storage", title: "Container networking and storage", summary: "Connect containers, publish ports and persist data with volumes, knowing what happens underneath.", minutes: 15, level: "core" },
      { slug: "image-security-and-registries", title: "Image security and registries", summary: "Run as non-root, keep secrets out of layers, read a scan result, and tag and pin images so deploys are traceable.", minutes: 14, level: "core" },
    ],
  },
  {
    id: "cicd",
    path: "devops",
    number: "13",
    title: "CI/CD and delivery",
    summary:
      "Pipelines that test every change and release it without ceremony.",
    lessons: [
      { slug: "git-workflows", title: "Git workflows for teams", summary: "Choose trunk-based development or short-lived branches and keep the main branch always releasable.", minutes: 13, level: "core" },
      { slug: "ci-pipeline-design", title: "Designing a CI pipeline", summary: "Structure build, test and analysis stages so feedback arrives in minutes and failures are trustworthy.", minutes: 16, level: "core" },
      { slug: "github-actions", title: "GitHub Actions in practice", summary: "Write workflows with caching, matrices, reusable workflows and short-lived cloud credentials.", minutes: 18, level: "core" },
      { slug: "artifacts-and-versioning", title: "Artifacts, versioning and immutable builds", summary: "Build once, tag immutably and promote the same artifact through every environment.", minutes: 14, level: "core" },
      { slug: "continuous-delivery", title: "Continuous delivery and environments", summary: "Design the path from merge to production on Kubernetes with environments, promotion gates and automated rollback.", minutes: 16, level: "core" },
      { slug: "pipeline-security", title: "Securing the pipeline and supply chain", summary: "Protect secrets in CI and adopt dependency scanning, software bills of materials and signed provenance.", minutes: 16, level: "advanced" },
    ],
  },
  {
    id: "kubernetes",
    path: "devops",
    number: "14",
    title: "Kubernetes",
    summary:
      "The objects, the control loops behind them, and how to run and debug real workloads.",
    lessons: [
      { slug: "kubernetes-architecture", title: "How Kubernetes works", summary: "Describe the control plane, nodes and the reconciliation loop that everything else builds on.", minutes: 16, level: "core" },
      { slug: "pods-deployments-services", title: "Pods, Deployments and Services", summary: "Deploy an application, scale it and give it a stable address inside the cluster.", minutes: 17, level: "core" },
      { slug: "configuration-and-secrets", title: "ConfigMaps, Secrets and configuration", summary: "Inject configuration and secrets into workloads and roll out changes safely.", minutes: 14, level: "core" },
      { slug: "networking-and-ingress", title: "Networking, Ingress and the Gateway API", summary: "Trace a request from the internet to a pod and expose services with Ingress or the Gateway API.", minutes: 20, level: "core" },
      { slug: "health-resources-and-autoscaling", title: "Probes, resources and autoscaling", summary: "Set probes, requests and limits correctly and scale on the right signal.", minutes: 18, level: "core" },
      { slug: "rollouts-helm-and-kustomize", title: "Rollouts, Helm and Kustomize", summary: "Ship changes with rolling updates and package manifests so every environment is one command.", minutes: 17, level: "core" },
      { slug: "gitops-with-argo-cd", title: "GitOps with Argo CD", summary: "Deploy by merging to a repository and let a controller reconcile the cluster to match it.", minutes: 16, level: "advanced" },
      { slug: "rbac-and-cluster-security", title: "RBAC and cluster security", summary: "Apply least privilege with RBAC, service accounts, pod security standards and network policies.", minutes: 17, level: "advanced" },
      { slug: "storage-and-stateful-workloads", title: "Storage and stateful workloads", summary: "Use persistent volumes and StatefulSets, and decide when a database belongs in the cluster.", minutes: 16, level: "advanced" },
      { slug: "debugging-kubernetes", title: "Debugging workloads in Kubernetes", summary: "Diagnose pending pods, crash loops, failing probes and network problems with a repeatable method.", minutes: 17, level: "core" },
    ],
  },
  {
    id: "platform",
    path: "devops",
    number: "15",
    title: "Cloud, infrastructure as code and operations",
    summary:
      "Provision the infrastructure under the cluster and watch everything that runs on it.",
    lessons: [
      { slug: "cloud-fundamentals", title: "Cloud fundamentals for backend engineers", summary: "Reason about compute, virtual networks, identity and managed services on any major cloud.", minutes: 17, level: "core" },
      { slug: "running-production-clusters", title: "Running production clusters", summary: "Choose a managed offering, plan upgrades and control multi-tenancy and cost.", minutes: 16, level: "advanced" },
      { slug: "terraform-and-iac", title: "Infrastructure as code with Terraform", summary: "Describe infrastructure in code, manage state safely and structure modules for more than one environment.", minutes: 18, level: "core" },
      { slug: "environments-and-secrets", title: "Environments, configuration and secrets management", summary: "Keep development, staging and production alike, and manage secrets with a dedicated store.", minutes: 15, level: "core" },
      { slug: "monitoring-with-prometheus-and-grafana", title: "Monitoring with Prometheus and Grafana", summary: "Collect metrics, build dashboards that answer questions and write alerts worth waking up for.", minutes: 19, level: "core" },
      { slug: "logging-and-tracing-pipelines", title: "Log and trace pipelines", summary: "Ship structured logs and traces from a cluster with OpenTelemetry and keep the bill under control.", minutes: 15, level: "advanced" },
      { slug: "commit-to-production", title: "From commit to production, end to end", summary: "Follow one Spring Boot service through build, image, pipeline, GitOps and a monitored Kubernetes rollout.", minutes: 20, level: "advanced" },
    ],
  },
];

export const getPath = (id: string): LearningPath | undefined => paths.find((p) => p.id === id);
export const tracksIn = (path: PathId): Track[] => tracks.filter((t) => t.path === path);

const trackById = new Map<TrackId, Track>(tracks.map((t) => [t.id, t]));

export function getTrack(id: string): Track | undefined {
  return trackById.get(id as TrackId);
}

export function getLesson(track: string, slug: string): { track: Track; lesson: LessonMeta; index: number } | undefined {
  const t = getTrack(track);
  if (!t) return undefined;
  const index = t.lessons.findIndex((l) => l.slug === slug);
  if (index < 0) return undefined;
  return { track: t, lesson: t.lessons[index], index };
}

/** Every lesson in reading order, with its track. */
export const allLessons: { track: Track; lesson: LessonMeta }[] = tracks.flatMap((track) =>
  track.lessons.map((lesson) => ({ track, lesson })),
);

/** The lesson before and after, crossing track boundaries. */
export function neighbours(track: TrackId, slug: string) {
  const i = allLessons.findIndex((e) => e.track.id === track && e.lesson.slug === slug);
  return {
    prev: i > 0 ? allLessons[i - 1] : undefined,
    next: i >= 0 && i < allLessons.length - 1 ? allLessons[i + 1] : undefined,
  };
}

export const lessonHref = (track: TrackId, slug: string) => `/learn/${track}/${slug}`;
