# Brief for the second audit (10 December 2026)

The owner asked for every page to be checked again: is the content correct, and does the learning path make sense against what the industry actually uses today. Every file has already had one technical review, so easy errors are gone. Your job is the second look a sceptical staff engineer would give before putting their name on it.

Read `docs/briefs/reviewer.md` first and follow it (what to check, how to change things, what not to run). This brief adds to it and wins where they differ.

## Two questions for every file

1. **Is it correct today?** Verify version-sensitive and checkable claims against primary sources with a web search: official docs, release notes, RFCs, papers. It is December 2026. Look hardest at: defaults and limits, version numbers and release status, API and annotation names, CLI flags, YAML fields and `apiVersion`s, pricing and quota figures, anything described as "current", "new", "deprecated" or "recommended". Recompute arithmetic.
2. **Is it what a working team would actually do?** Flag anything that teaches a tool, pattern or default the industry has moved away from, anything a senior reviewer would call cargo cult, and anything important for the job that is missing. Name the current practice and the source that shows it.

## One question for every track

Read the track's lessons in registry order (`src/content/curriculum.ts`) as a learner would. Does each lesson need only what came before it? Is the order the one you would teach in? Is there a gap a new hire would fall into, a lesson that is redundant, or a topic given too much or too little room compared with how much of the job it is? Does the track end somewhere useful (the learner can do a named piece of real work)?

## Rules for this pass

- Edit only the files in your assigned set, and only for real errors, outdated statements and broken teaching steps. No voice rewrites, no restructuring for taste.
- Do not edit the registry, components, scripts, styles or docs. Path and ordering recommendations go in your report.
- The visual theme is being redesigned at the same time. Do not take diagram screenshots and do not use the browser pane; judge diagrams from their source (are the nodes, arrows and steps technically right) and from `pnpm check:content <path>` layout warnings.
- Docker: use only images already on this machine. Do not pull new images, and never run any `prune` command. No Kubernetes, Helm, Terraform or cloud CLIs here; do not install them.
- Do not run `pnpm build`, `pnpm dev`, `pnpm gen`, or any git command that changes state.
- After editing a file run `pnpm check:content <path>`. Zero FAIL and zero warnings in your set when you finish.
- Finish one file before starting the next.

## Report back (this is all the tech lead will see), under 450 words

1. A table: file, verdict (clean, or number of corrections), and each substantive correction with the source that settled it.
2. **Track verdict**, one short paragraph per track: does the order work, what is missing, what is outdated, what you would cut. Be specific: name the lesson and the change.
3. Registry changes you recommend (reorder, rename, add, remove), most valuable first.
4. Anything you doubt but could not settle.
