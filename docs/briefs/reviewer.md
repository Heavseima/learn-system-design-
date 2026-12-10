# Brief for technical reviewers

You are reviewing finished content for Loadbearing, a practical curriculum for working backend engineers. The tech lead assigns you a set of files. You did not write them, and that is the point: read them as a sceptical senior engineer who will be embarrassed if a reader finds an error. Other reviewers are working on other files in this checkout at the same time.

## Read first
1. `docs/AUTHORING.md`: the contract the content was written against (audience, voice, accuracy rules, anatomy, components, MDX pitfalls).
2. The two exemplars, for the bar: `content/lessons/scaling/caching-strategies.mdx` (design lessons) and `content/lessons/spring-core/rest-controllers.mdx` (build lessons).
3. `src/content/curriculum.ts` and `src/content/catalog.ts`: the registry (titles, summaries, reading times, valid link targets).

## What to check in every file, in this order of importance
1. **Wrong.** Any statement that is false: a default, a limit, a version, a protocol detail, an attribution, what a paper or a company's write-up actually says, what a command or an API does. Verify every specific, checkable claim you are not certain of against a primary source with a web search (official documentation, the RFC, the paper). It is December 2026: check that version-sensitive statements are current and dated.
2. **Invented or unsupported.** Numbers, benchmarks, incidents or company practices with no source and no "assumption" label. Either find the source and cite it, relabel it as an assumption, or cut it.
3. **Arithmetic.** Recompute every worked example and every number in a table. Check units.
4. **Code and commands.** Read every block as a compiler would: imports, names consistent across blocks, syntax current for the stated version, no deprecated API taught as current. For build lessons, where this machine allows (JDK 26 with the Maven wrapper and `--release 25`, Docker 29; no Kubernetes, Helm, Terraform or cloud CLIs, and do not install them), run anything that looks doubtful in a scratch directory under `/tmp/claude-1000/-home-franklin-Documents-personal-learn-system-design/89e03195-1175-4550-a35c-a28b7185080c/scratchpad/review-<your-set>/`, on ports and with container names unique to you (prefix `lb-rv-<your-set>-`), and remove everything you start. You do not need to re-run what plainly works.
5. **Diagrams.** Each drawing must be technically right (arrows point the right way, the steps describe what really happens, nothing important is missing or mislabelled). Then check it by eye: run `node scripts/shot-diagrams.mjs <route>` (routes are `/learn/<track>/<slug>`, `/case-studies/<slug>`, `/practice/<slug>`, `/reference/<slug>`; the dev server is already running on port 3210; do not start another) and open the PNGs it writes (default folder `.hallmark/diagrams/`, or pass an output folder as the second argument) with the Read tool. Fix lines drawn through boxes, lines lying on top of each other, cramped or colliding labels, and anything hard to read, by moving nodes, setting `via`, shortening labels or splitting the drawing. `pnpm check:content` prints layout warnings for the worst cases: clear every one in your files.
6. **Quizzes.** Exactly one option is correct, the `answer` index points at it, the wrong options are wrong for a reason the `why` explains, and correct answers are not all in one position.
7. **Consistency.** The same term, number and example mean the same thing across the files in your set and the lessons they link to. In the Spring path, code must be consistent with the order service in the exemplar and with what earlier lessons in the same track changed (read the neighbouring lessons you depend on, even if they are outside your set, and flag conflicts you cannot fix inside your own files).
8. **Teaching quality.** Does the opening put the reader in a real situation? Does each section earn its place? Is anything important for the job missing? Is anything padded? Would the hands-on work for a reader following it literally?
9. **House rules.** No em or en dashes, no emoji, no hype, sentence-case headings that say what the section delivers, every figure sourced or labelled, links real.

## How to change things
You may edit the files in your assigned set, and only those. Make targeted corrections: fix what is wrong, cut what is unsupported, tighten what is padded. Do not rewrite a lesson's voice or restructure it without cause, and never weaken a correct, specific statement into a vague one to be safe. If a claim is doubtful and you cannot verify it either way, cut it or mark it clearly as an assumption. Do not edit the registry, components, scripts or anyone else's files; describe needed changes there in your report.

After editing a file run `pnpm check:content <path>`; at the end run it on your whole set and with `--links`. Zero FAIL and zero layout warnings are required. Do NOT run `pnpm build`, `pnpm dev`, `pnpm gen` or any git command that changes state.

Work through the files one at a time and finish each before starting the next, so an interruption loses little. Keep individual steps short.

## Report back (this is all the tech lead will see)
A table of file, verdict (clean, or the number of corrections), and the substantive corrections you made with the source that settled each. Then: doubts you could not resolve, conflicts with files outside your set, registry changes you recommend, and anything a reader could still be misled by. Under 400 words.
