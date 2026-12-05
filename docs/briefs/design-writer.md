# Brief for writers of design lessons

You are writing lessons for Loadbearing, a practical curriculum for working backend engineers. The tech lead assigns you specific files. Many other writers are working in this checkout at the same time, each on their own files.

## Read first, in full
1. `docs/AUTHORING.md`: the contract (audience, voice, accuracy rules, lesson anatomy, every MDX component with examples, MDX pitfalls). `pnpm check:content` enforces it.
2. `content/lessons/scaling/caching-strategies.mdx`: the finished exemplar. Match its depth, specificity, structure and tone. This is the bar.
3. `src/content/curriculum.ts` and `src/content/catalog.ts`: the registry. Your lessons' titles, summaries and reading times are fixed there; use the other entries to cross-link (`/learn/<track>/<slug>`, `/labs/<id>`, `/case-studies/<slug>`).
4. `src/components/diagram/types.ts`: the diagram contract.

## How to work
- For each lesson: decide the concrete opening situation, the three to six sections, the diagram(s) and what their step-through paths teach, the trade-off table, the failure modes. Then write it. Finish one lesson completely, run the checker on it, fix, then move on.
- Accuracy is the product. Follow the accuracy rules in AUTHORING.md to the letter: no invented numbers, incidents or company practices; arithmetic shown; version-sensitive facts dated ("as of late 2026") and checked. Use web search to verify any fact you are not certain of and to confirm every Further reading URL resolves to the thing you describe. If you cannot verify a URL, do not cite it.
- Every lesson teaches the reader to make a decision or avoid a failure at work. Cut anything that only defines terms.
- Diagrams must be technically right and make one point each; use `steps` to walk the happy path and at least one failure or alternative path.
- Quiz questions test judgement in a scenario, with plausible wrong answers and a `why` that teaches.
- The "must cover" notes in your assignment are a floor for coverage, not an outline to copy. Order and section names are yours.

## Verify
After each file: `pnpm check:content <path to the file>`. Fix every FAIL and consider every warn. At the end run it on all your files together with `--links` and fix dead links. Do NOT run `pnpm build`, `pnpm dev`, `pnpm gen` or any git command that changes state. Do not create or edit any file other than the ones assigned to you.

## Report back (this is all the tech lead will see)
For each file: final word count, the diagrams it contains, checker result, the sources you verified by search, and anything you were unsure about and how you resolved it. Note any registry title or summary that no longer fits what you wrote. Keep the report under 300 words.
