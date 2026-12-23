# Agent Instructions

Follow the engineering guidelines in `docs/guidelines` (precedence and overrides are governed by `docs/guidelines/core/precedence.md`).

## Repository documentation

- Checks and git workflow: [`CONTRIBUTING.md`](CONTRIBUTING.md)
- Tooling and code generators: [`docs/tooling.md`](docs/tooling.md)
- Codebase patterns: [`docs/patterns/README.md`](docs/patterns/README.md)
- Component architecture and spec guidelines: [`docs/design/component-architecture.md`](docs/design/component-architecture.md) and [`docs/design/component-guidelines.md`](docs/design/component-guidelines.md)
- Solid demo app specifics: [`apps/solid-demo/AGENTS.md`](apps/solid-demo/AGENTS.md)

## Artifacts

- **Assessments**: No separate file. Put the assessment at the top of the plan, or in the change description for small work.
- **Plans**: `docs/plans/` (create only when the first plan is written; no placeholder files). Name files `<short-slug>.md` with no sequence numbers. Delete a plan when the work ends, after moving anything lasting to a decision record, code comment, or doc.
- **Design docs**: `docs/design/` (existing folder). Name files `<short-slug>.md`.
- **Decision records**: `docs/decisions/` (create only when the first record is written). Name files `<short-slug>.md`. Supersede a decision record with a new one that links to the old; do not edit existing records.
- **User docs**: `apps/docs/` (placeholder SolidStart project, modeled on `../pureform-docs/apps/docs` with content under `apps/docs/content/` once created; skip `@pureform-docs/*` plugins until published). Package-level reference also lives in each package's `README.md`, and interactive component stories live in `apps/storybook-web/`. Keep user docs separate from `docs/guidelines/`.

## Agent rules

- Commit, push, and open pull requests only when explicitly asked. Never change branch protections, remotes, or git config.
- Never edit generated files by hand (`.pureform/`, `styled-system/`, `dist/`, `packages/anatomy/src/generated.ts`, Hatsu-generated `.github/workflows/*.yaml` and `cliff.toml`). Regenerate them with their documented commands.
- Run checks non-interactively (`omni -i run ...`) and scope checks to the packages you changed (`-p <project>`); avoid running the full e2e suite unless integrating or explicitly requested.
- Update `CONTRIBUTING.md`, `docs/tooling.md`, and `docs/patterns/` in the same change when you alter check commands, tooling, a pattern, or the git workflow they describe.
