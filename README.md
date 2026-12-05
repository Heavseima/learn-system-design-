# Loadbearing

A practical curriculum for working backend engineers: system design (including LLM and agent systems), Spring Boot from the first controller to microservices, and DevOps from Docker to Kubernetes. Lessons with step-through architecture drawings, case studies in design-doc form, interactive simulators, practice exercises and reference sheets.

## Run it

```bash
pnpm install
pnpm dev
```

Open http://localhost:3000. Progress is saved in the browser; accounts and sync need the environment variables in `.env.example`.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Development server |
| `pnpm build` | Production build |
| `pnpm typecheck` | Type check |
| `pnpm lint` | ESLint |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm check:content` | Validate every MDX file against the authoring contract |
| `pnpm gen` | Regenerate the content manifest after adding an MDX file |

## Where things live

- `content/`: lessons, case studies, exercises and reference sheets as MDX
- `src/content/`: the registry that fixes every slug and title
- `src/components/diagram/`: the architecture and sequence drawing kit
- `src/labs/`: the simulators
- `docs/AUTHORING.md`: how content is written
- `docs/ENGINEERING.md`: how code is written
