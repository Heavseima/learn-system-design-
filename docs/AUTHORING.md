# Authoring contract

Every lesson, case study, exercise and reference sheet in Loadbearing follows this contract. `pnpm check:content` enforces most of it. The finished exemplar is `content/lessons/scaling/caching-strategies.mdx`: read it before writing anything.

## Who you are writing for

A working engineer with one to five years of experience. They can build a CRUD service and ship it. They have not yet had to choose a partition key, size a cache, run an incident or put an LLM on a request path. They are reading to do their job better next month, not to pass an exam.

So every piece answers three questions: **what breaks without this**, **how does it actually work**, and **what would I do on Monday**.

## Voice

- Plain, direct, specific. Second person. Present tense.
- Lead with a concrete situation and real numbers, then the mechanism, then the trade-off.
- Prefer a number to an adjective. "About 0.5 ms" beats "very fast".
- State trade-offs as costs: what you pay, when it bites.
- Short paragraphs. One idea each. No throat-clearing, no summary of what you are about to say.
- Never: em or en dashes (use a comma, colon, full stop or parentheses), emoji, exclamation marks, "delve", "seamless", "robust", "leverage", "in today's world", "game-changer", "it's not X, it's Y", rhetorical questions as headings.
- Headings are sentence case and say what the section delivers ("Why delete instead of set"), never a bare category ("Overview", "Introduction", "Conclusion").

## Accuracy rules (these are not negotiable)

1. **Never invent a figure, benchmark, quote, company practice or incident.** If you state a number, it is either arithmetic shown on the page, a widely documented constant with its source named in the sentence, or a clearly labelled assumption ("assume 2 KB per row").
2. **Name the source in the prose** for any claim about a specific system or company ("as described in the Dynamo paper"), and list it in Further reading.
3. **Further reading links must be real.** Only cite a URL you are confident exists: papers, official documentation, engineering blogs, RFCs, well-known books. Prefer stable hosts (usenix.org, acm.org, arxiv.org, rfc-editor.org, official docs). If unsure a URL is right, verify it with a web search or leave it out. Three real sources beat six doubtful ones.
4. **Version-sensitive claims get a date.** Defaults, limits, prices and product behaviour change. Say "as of late 2026" or name the version, and check current documentation with a web search before writing it. Never state LLM prices or context-window sizes as fixed facts: give them as "an assumed price of X per million tokens" in worked examples.
5. **Distinguish models from measurements.** A worked example is illustrative arithmetic; say so.
6. If you are not sure something is true, do not write it. Cut the sentence.

## Files and the registry

- The registry fixes every slug: `src/content/curriculum.ts` (lessons) and `src/content/catalog.ts` (case studies, labs, exercises, sheets). **Do not edit the registry, rename slugs or add files that are not in it.** If a title or summary there is wrong for what you wrote, say so in your final report.
- Lessons: `content/lessons/<track>/<slug>.mdx`. Case studies: `content/case-studies/<slug>.mdx`. Exercises: `content/practice/<slug>.mdx`. Reference sheets: `content/reference/<slug>.mdx`.
- The page supplies the title, summary, reading time and breadcrumbs from the registry. **Do not write a `#` heading or repeat the title.**
- The first line of every file except exercises is `export const reviewed = "2026-12";`.
- Write to roughly the reading time in the registry at 130 words a minute. Lessons run 1,500 to 2,400 words.

## Two lesson shapes

The path a track belongs to decides the shape (`paths` in `src/content/curriculum.ts`).

- **Design lessons** (the System design path) reason about trade-offs. Exemplar: `content/lessons/scaling/caching-strategies.mdx`.
- **Build lessons** (the Spring Boot and DevOps paths) are hands-on: the reader types code and commands and sees a result. Exemplar: `content/lessons/spring-core/rest-controllers.mdx`.

Both share the voice, the accuracy rules, the components and the last three sections.

### Design lesson anatomy

In this order:

1. **Opening** (no heading): two or three short paragraphs. A concrete production situation with numbers, then what this lesson gives the reader.
2. **Three to six topic sections** (`##`), each named for what it delivers. These carry the mechanism, at least one diagram, at least one trade-off or comparison table, worked arithmetic where the topic has any, and code or configuration only where a reader would actually type it.
3. `## Failure modes`: how this goes wrong in production. Each one named in bold, with what it looks like and the standard fix.
4. `## Checklist`: a task list (`- [ ] ...`) of six to ten things to verify in a real design. Each item is checkable.
5. `## Check yourself`: exactly one `<Quiz>` with four or five questions.
6. `## Further reading`: three to six real sources, each a link plus one sentence on what it gives.

### Build lesson anatomy

In this order:

1. **Opening** (no heading): the task a working engineer is handed ("the order service needs to reject bad input with a useful error") and what the reader will have running by the end. Name the versions the lesson was written against in one sentence, for example "Written against Spring Boot 4.0 and Java 25" or "Kubernetes 1.35". **Check the current stable versions with a web search before you write**, and use the idioms current for that version.
2. **Three to six topic sections** (`##`): each introduces one concept, shows the smallest real code or command for it, and explains what the framework or tool does underneath. At least one diagram (a request path, a lifecycle, a pipeline, cluster objects) and at least one table (options compared, defaults, when to use which). Explain the why, not just the how: a reader should be able to predict what happens when they change a line.
3. `## Hands-on`: a numbered exercise the reader does on their own machine in 15 to 30 minutes, building on the lesson. State the starting point, each step with the exact command or code, and **what they should see** at the end (an HTTP response, a log line, `kubectl get` output). Everything must work as written. Use only free, local tooling: a JDK, Maven or Gradle, Docker, `kind` or `minikube`, `kubectl`, a free GitHub repository.
4. `## Common mistakes`: the errors people really hit, each in bold with the symptom (ideally the actual error message) and the fix.
5. `## Checklist`: a task list (`- [ ] ...`) of six to ten things to verify before this goes to production.
6. `## Check yourself`: exactly one `<Quiz>` with four or five questions. Prefer "what does this code or manifest do" and "why is this failing" over recall.
7. `## Further reading`: three to six real sources. Official documentation first (docs.spring.io, kubernetes.io, docs.docker.com, docs.github.com), then one or two deeper references.

Rules for code in build lessons:

- Every fenced block has a language: `java`, `yaml`, `dockerfile`, `bash`, `xml`, `kotlin`, `groovy`, `properties`, `sql`, `json`, `hcl`, `promql`, `lua`, `toml`. Output the reader should see goes in a `text` block.
- Code must be correct and complete enough to run when placed in the file the prose names. Name the file in the sentence before the block ("In `OrderController.java`:"). No pseudo-code, no `// ...` standing in for the part that matters.
- Use current idioms: constructor injection, records for DTOs, `RestClient` over `RestTemplate`, `SecurityFilterChain` beans, `jakarta.*` imports, `apiVersion: apps/v1`, multi-stage Dockerfiles, pinned action versions. Do not teach deprecated APIs except to say what replaced them.
- Keep blocks under 40 lines. Split a long file across two blocks with prose between them.
- Shell commands are one per line with no `$` prompt, so the copy button gives something runnable.
- One running example per track where possible (an order service for Spring, the same service for DevOps), so lessons build on each other.
- Build lessons need at least three code or command blocks.

What the exemplar's author learned, which applies to every build lesson:

- **Run the code. Reading it is not enough.** Pull the blocks out of your MDX into a scratch project and build and run them. Several confident assumptions turned out wrong until tested. The outputs you print must be outputs you saw.
- **Each file appears once**, in the section that teaches it. Hands-on lists those files and adds the rest, so nothing is duplicated. Split a long file into blocks in the order they are pasted and say where each block goes.
- **Each mistake carries its real symptom**: the log line, the status code, the error text. Quiz questions ask the reader to predict a symptom.
- Word count runs over quickly. Trim prose, not code.

The Spring path's running example is the **order service** from the exemplar (package `com.example.orders`; `Order`, `OrderService`, `OrderRepository`, `OrderController`, the request and response records; Spring Boot 4.2, Java 25, Maven wrapper). Every Spring lesson starts from that project and says so in one sentence with a link. A lesson may only assume code that the exemplar contains or that the lesson itself shows; when it needs something another lesson builds (a JPA entity, a security config), it shows the minimum itself and links to that lesson. The DevOps path ships that same service: it assumes a built Spring Boot jar or its source and never requires the reader to have finished the Spring path.

Link to neighbouring lessons where a concept is covered properly elsewhere (`[replication lag](/learn/data/replication)`) instead of re-explaining it. Cross-path links are encouraged: a Spring lesson on resilience links to the design lesson on timeouts and retries; a Kubernetes lesson on probes links to the Spring lesson on Actuator. Internal links are checked against the registry.

## Components

All of these are available in MDX without importing.

### `<ArchDiagram>`

A boxes-and-arrows architecture drawing on a grid, with optional step-through paths. Types: `src/components/diagram/types.ts`.

```mdx
<ArchDiagram
  title="Cache-aside around a product API"
  nodes={[
    { id: "client", label: "Client", kind: "client", col: 1, row: 2 },
    { id: "api", label: "Product API", kind: "service", col: 2, row: 2 },
    { id: "cache", label: "Redis", kind: "cache", col: 3, row: 1, note: "TTL 300 s" },
    { id: "db", label: "Postgres", kind: "database", col: 3, row: 3 },
  ]}
  edges={[
    { from: "client", to: "api", label: "request", both: true },
    { from: "api", to: "cache", label: "get, set, del", via: "v", both: true },
    { from: "api", to: "db", label: "select", via: "v" },
  ]}
  steps={[
    { title: "Cache hit", text: "One lookup answers the request.", path: ["client", "api", "cache"] },
  ]}
  caption="One sentence on what to notice."
/>
```

- **Node kinds:** `service` (default), `client`, `database`, `cache`, `queue`, `balancer`, `storage`, `external`, `worker`, `model`, `gateway`.
- **Grid:** `col` and `row` start at 1. At most 5 columns and 5 rows, at most 12 nodes. Leave empty cells for air. If it does not fit, it is two drawings.
- **Edges:** straight when the nodes share a row or column, one elbow otherwise. `via: "v"` makes the elbow leave vertically first; use it to stop two edges from the same box overlapping. `style: "async"` draws a dashed line for queued or eventual flows. `both: true` puts arrowheads at both ends.
- **Edges must not pass through a third box.** Connect neighbours, or route around using another row.
- **Labels:** node labels under 28 characters (they wrap at 14). Edge labels of 8 characters or fewer between horizontally neighbouring boxes; up to 18 on an elbow or across an empty cell. `note` (under 22 characters) is for a measurement or a fact, set in mono.
- **`groups`** draw a dashed boundary with a label: `{ label: "Region A", col: 2, row: 1, cols: 2, rows: 3 }`. Use for regions, trust zones, a VPC.
- **`steps`** are the point of the drawing. Give two to four named paths (the happy path, the miss, the failure). Each `path` lists node ids in visiting order, and consecutive ids must share an edge. Text is one or two sentences on what happens and why it matters.
- Draw what the lesson is about, not the whole company. Six boxes that make one point beat fifteen that make none.

### `<SequenceDiagram>`

Messages between participants over time. Use for protocols, races and failure timelines.

```mdx
<SequenceDiagram
  title="A stale value written after the invalidation"
  actors={["Reader", "Writer", "Cache", "Database"]}
  messages={[
    { from: "Reader", to: "Cache", label: "get product:42" },
    { from: "Cache", to: "Reader", label: "miss", kind: "reply" },
    { from: "Writer", to: "Database", label: "update price = 12" },
    { note: "The cache now says 10 until the TTL fires." },
  ]}
  caption="..."
/>
```

Two to five actors (names under 18 characters), up to 16 rows, message labels under 34 characters. `kind`: `call` (default), `reply` (dashed), `async` (open arrowhead), `fail` (ends in a cross). A message from an actor to itself draws a self-call. A `{ note }` row spans the drawing.

### `<Callout>`

A drawing note set apart from the prose. Two to four per lesson, each earning its place.

```mdx
<Callout kind="production">
Redis ships with `maxmemory-policy noeviction`. Set it explicitly.
</Callout>
```

Kinds: `production` (what teams running this actually do or trip over), `failure` (a failure worth stopping for), `rule` (a rule of thumb with its limits), `decision` (how to choose), `ai` (how this changes when a model is on the path), `note`. Leave a blank line after the opening tag only if the body has more than one paragraph.

### `<Lab>`

Sends the reader to a simulator. Use it in every lesson whose registry entry lists `labs`, placed right after the concept the lab demonstrates. The body is one sentence on what to do there.

```mdx
<Lab id="cache">Replay a skewed workload and expire the hottest key under load.</Lab>
```

Ids: `capacity`, `load-balancer`, `consistent-hashing`, `cache`, `rate-limiter`, `quorum`, `queue`, `tail-latency`, `availability`, `llm-cost`.

### `<Quiz>`

```mdx
<Quiz
  questions={[
    {
      q: "A service uses cache-aside with a hit ratio of 0.95. The cache is restarted at peak. What happens to the database first?",
      options: ["Read load rises by about 5%", "Read load rises to about 20 times normal", "Nothing"],
      answer: 1,
      why: "At 0.95 the database serves 5% of reads. Empty cache means all of them: 20 times as many.",
    },
  ]}
/>
```

Four or five questions, three or four options each. `answer` is the zero-based index. Vary the position of the right answer.

- Ask for a **decision, a prediction or a diagnosis**, in a concrete scenario. Never "which of these defines X".
- Wrong options are mistakes engineers really make, each plausible to someone who half-understood the lesson. No joke options.
- `why` explains the right answer and where the most tempting wrong one fails, in one to three sentences.

### Tables

GitHub-flavoured markdown tables. Use them for trade-offs, comparisons and estimates. First column names the row; keep cells to a phrase, not a paragraph. A table with more than seven rows probably wants splitting.

### Code

Fenced blocks with a language, always. In design lessons show code or configuration a reader would really write: a schema, a query, a retry loop, a config stanza, 25 lines at most, in TypeScript, SQL, shell or YAML; arithmetic and pseudocode go in a `text` block. Build lessons follow the code rules above. Every block gets a copy button. Highlighting is three steps of one ink, so do not rely on colour to make a point: say it in the prose.

## Case study anatomy

Case studies are design documents. Required `##` sections, in this order:

1. Opening (no heading): what is being built and the one thing that makes it hard.
2. `## Requirements`: functional requirements, then quality targets with numbers (latency percentiles, availability, durability, scale), then explicit non-goals.
3. `## Estimates`: assumptions stated, arithmetic shown, a results table (requests per second, storage, bandwidth, machine counts). Say which numbers drive the design.
4. `## Interface`: the API as a short table or code block: endpoints or RPCs, key fields, idempotency and pagination where they matter.
5. `## Data model`: tables or keys, the partition key and why, the indexes, which store and why that store.
6. `## Architecture`: an `<ArchDiagram>` with steps for the main read path, the main write path and one failure path, then prose walking it.
7. `## Deep dives`: two to four `###` subsections on the hard parts. This is where the case study earns its length.
8. `## Failure modes`: what breaks, what the user sees, how the design contains it.
9. `## Growing the system`: what changes at 10 times and 100 times the load, and the order to make the changes in.
10. `## What to monitor`: the handful of signals and SLOs that tell you the design is healthy.
11. `## Further reading`: real sources, including published write-ups of real systems of this kind where they exist.

Case studies run 2,400 to 3,400 words, need at least one `<ArchDiagram>` and two tables, and link back to the lessons they build on. Present real companies' designs only as far as their own published write-ups go, and attribute them.

## Exercise anatomy

Exercises have no `reviewed` export. Design exercises are answered in prose; build exercises (the Spring Boot and DevOps ones) are small projects done on the reader's machine, where the brief is a spec, the answer pad holds their notes and decisions, the rubric lists observable acceptance criteria ("`POST /orders` with a negative quantity returns 400 with a problem body"), and the model answer walks the key files. Required sections:

1. `## The brief`: the scenario as a product manager would hand it over, with scale numbers and constraints, and what a finished answer must contain.
2. `## Your design`: one sentence of instruction, then `<AnswerPad />`.
3. `## Rubric`: `<Rubric items={[{ id: "partition-key", text: "Names a partition key and justifies it against the access pattern" }, ...]} />` with six to twelve checkable items.
4. `## Model answer`: `<ModelAnswer>` wrapping a worked answer of 500 to 1,200 words with a diagram. It is one good answer, and says where reasonable engineers would choose differently.

## Reference sheet anatomy

Dense, scannable, mostly tables. One opening paragraph on how to use the sheet, then `##` sections. Every figure names its source and the year it holds for. Cheat sheets for tools name the version they were checked against. No quiz, no checklist requirement.

## MDX pitfalls

- A bare `<` or `{` in prose is parsed as JSX. Write "less than" or put it in backticks. `<=` and `>=` in a table cell go in backticks.
- JSX props are JavaScript: strings in double quotes, apostrophes inside them are fine, double quotes inside them are not (rephrase).
- Leave a blank line between markdown and a JSX block.
- Do not import anything and do not write inline HTML or `style` attributes.

## Before you report done

```bash
pnpm check:content content/lessons/<your-track>
```

Fix every `FAIL`. Read each `warn` and fix it or be able to say why not. Then re-read each file once as the reader: would a busy engineer finish it, and would they do something differently afterwards?

Do **not** run `pnpm build`, `pnpm dev` or `pnpm gen` while other people are working in the repository: the checker compiles your files on its own and is the only verification you need.
