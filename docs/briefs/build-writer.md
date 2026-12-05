# Brief for writers of build (hands-on) lessons

You are writing hands-on lessons for Loadbearing, a practical curriculum for working backend engineers: the Spring Boot path and the DevOps path. The tech lead assigns you specific files. Many other writers are working in this checkout, and on this machine, at the same time.

## Read first, in full
1. `docs/AUTHORING.md`: the contract. Pay particular attention to "Two lesson shapes", "Build lesson anatomy", the rules for code in build lessons, what the exemplar's author learned, the note on the order-service running example, the components and the MDX pitfalls. `pnpm check:content` enforces it.
2. `content/lessons/spring-core/rest-controllers.mdx`: the finished exemplar for build lessons. Match its structure, depth, code quality and tone. This is the bar. It also defines the order service your lesson builds on or ships.
3. `content/lessons/scaling/caching-strategies.mdx`: the design-lesson exemplar, for the house voice.
4. `src/content/curriculum.ts` and `src/content/catalog.ts`: the registry. Your lessons' titles, summaries and reading times are fixed there; use the other entries to cross-link (`/learn/<track>/<slug>`, `/labs/<id>`). Cross-path links are encouraged.
5. `src/components/diagram/types.ts`: the diagram contract.

## Versions
It is December 2026. Before writing, establish the current stable versions of every tool your lessons use from official sources with a web search (release pages, official docs), state them in each lesson's opening, and use the idioms current for those versions. The Spring exemplar established Spring Boot 4.2 (Spring Framework 7.1, Jackson 3 under `tools.jackson`, `spring-boot-starter-webmvc`) on Java 25; stay on that line for Spring lessons and check anything that changed in Boot 4 against docs.spring.io rather than memory. Never teach a deprecated API except to say what replaced it.

## Run what you write
Code and commands in a build lesson must work as written, and outputs you print must be outputs you saw.
- Work in your own scratch directory: `/tmp/claude-1000/-home-franklin-Documents-personal-learn-system-design/89e03195-1175-4550-a35c-a28b7185080c/scratchpad/<your-first-lesson-slug>/`. Never build inside the repository.
- This machine has: JDK 26 (compile with the project's Maven wrapper and `--release 25` or `<java.version>25</java.version>`; there is no system Maven or Gradle, so generate projects from start.spring.io and use `./mvnw`), Docker 29 with a running daemon, `curl`, `git`, Node 22. It does NOT have `kubectl`, `kind`, `minikube`, `helm`, `terraform` or cloud CLIs, and you must not install them or download binaries.
- Because others share the machine: when you run a server to verify, use the port range given in your assignment (for example `--server.port=18xyz`) while the lesson text keeps the conventional port (8080). Name every container, network and volume you create with your assigned prefix, pull only official images from Docker Hub or the vendor's documented registry, and stop and remove everything you started (containers, volumes, networks, images you built) before you finish. Do not prune or touch anything you did not create.
- What you cannot run here (Kubernetes clusters, Terraform against a cloud, hosted CI) you verify line by line against the current official documentation, and you say in your report exactly which steps were run and which were verified by reading. In the lesson, expected output for unrun steps is the documented output shape, never an invented specific.

## How to work
- For each lesson: the task a working engineer is handed, the three to six concepts, the diagram and its step-through paths, the table, the hands-on exercise, the real mistakes. Write it, extract the code from your MDX and run it, fix the lesson from what you observe, run the checker, then move on.
- Explain what the framework or tool does underneath each block, so the reader can predict what changes when they change a line.
- Follow the accuracy rules in AUTHORING.md: nothing invented, version-sensitive facts dated, every Further reading URL verified (official documentation first).
- The "must cover" notes in your assignment are a floor for coverage, not an outline to copy.

## Verify
After each file: `pnpm check:content <path to the file>`. Fix every FAIL and consider every warn. At the end run it on all your files together with `--links`. Do NOT run `pnpm build`, `pnpm dev`, `pnpm gen` in the repository, or any git command that changes its state. Do not create or edit any repository file other than the ones assigned to you.

## Report back (this is all the tech lead will see)
For each file: the tool versions used, final word count, the diagram, checker result, which hands-on steps you actually ran and which you verified by reading, sources verified, and anything you were unsure about. Confirm you cleaned up containers, images and scratch servers. Under 350 words.
