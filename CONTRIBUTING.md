# Contributing

> **Keeping this up to date:** This document describes how the repository works today. Update it in the same PR as any change that makes it wrong (a new command, CI job, or git convention); fix or delete stale entries rather than leaving them.

## Checks

All workspace checks are orchestrated through Omni (`omni -i run ...` for non-interactive output). Narrow any command to specific packages with `-p <project>` (repeatable).

| Command                                            | Area                                                                                                 | Slow       | CI-only | Notes                                                                                                                                  |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `omni -i run -f=failed generate prepare`           | Generated registries & anatomy (`.pureform/`, `styled-system/`, `packages/anatomy/src/generated.ts`) | No         | No      | Run before type-aware lint and `tsc` so generated files exist.                                                                         |
| `omni -i run check`                                | Format (`oxfmt`), lint (`oxlint`, type-aware), and types (`tsc`) across workspace                    | Moderate   | No      | Runs `check:format`, `check:lint`, and `check:types`.                                                                                  |
| `omni -i run check:format`                         | Formatting (`bun x oxfmt --check`)                                                                   | No         | No      | Auto-fix with `bun x oxfmt <paths>` from repo root.                                                                                    |
| `omni -i run check:lint`                           | Linting (`bun x oxlint` from repo root, type-aware)                                                  | Moderate   | No      | Depends on `^build` so built declarations exist.                                                                                       |
| `omni -i run check:types`                          | Type-checking (`tsc --noEmit` on `tsconfig.json` and `tsconfig.node.json` when present)              | Moderate   | No      | Depends on `^build`.                                                                                                                   |
| `omni -i run build`                                | Build all packages (`vite build`)                                                                    | Moderate   | No      | Dependents and scripts read built `dist/`.                                                                                             |
| `omni -i run test:unit -p <project>`               | Unit tests (Vitest, 1 s per-test limit)                                                              | No         | No      | Fast targeted check for a changed package.                                                                                             |
| `omni -i run test:component -p <project>`          | Browser component tests (Vitest + Playwright Chromium)                                               | Yes        | No      | Enabled in `packages/solid`, `packages/react`, `packages/react-native`, `tests/component-suites`; sharded in CI.                       |
| `omni -i run test:e2e -p <project>`                | Browser E2E tests (Vitest + Playwright Chromium)                                                     | Yes        | No      | Enabled in `tests/component-suites`, `tests/browser-e2e-tests`, `apps/solid-demo`, `apps/storybook-web`; sharded in CI.                |
| `omni -i run test`                                 | Full unit, integration, component, and E2E suite                                                     | Yes (very) | No      | Slow across the whole workspace; narrow with `-p <project>` or run single files via `bun x vitest run -c vitest.config.e2e.ts <file>`. |
| `bun x hatsu config check`                         | Hatsu config lock and synced configs (`hatsu.config.lock.json`, `cliff.toml`)                        | No         | No      | Also run in CI `check` job.                                                                                                            |
| `bun x hatsu ci check`                             | Hatsu-generated GitHub Actions workflows                                                             | No         | No      | Also run in CI `check` job.                                                                                                            |
| `bun x hatsu commit verify --range <base>..<head>` | Commit messages and PR title format                                                                  | No         | No      | Enforced locally by `.git/hooks/commit-msg` and in CI `.github/workflows/commits.yaml`.                                                |

For browser tests locally, machine-specific browser settings (such as `CHROMIUM_PATH`) go in git-ignored `.env.local`.

## Git workflow

- **Default branch**: `main`.
- **Branching**: Work on short-lived branches (e.g. `feat/<slug>`, `fix/<slug>`, `chore/<slug>`, `refactor/<slug>`, `test/<slug>`, `ci/<slug>`) and open a PR into `main`.
- **Commit messages & PR titles**: Conventional Commits (`type(scope): subject`), validated locally by the Hatsu `commit-msg` hook (`bun run hooks:install`) and in CI by `.github/workflows/commits.yaml` (`verify`). Never skip hooks (`--no-verify`).
- **CI & code review**: `.github/workflows/ci.yaml` runs `check`, `build`, `test`, and sharded `test-shard` jobs, rolled up into the `CI Passed` gatekeeper job. CodeRabbit automatically reviews non-release PRs (`.coderabbit.yaml`).
- **Merging**: GitHub currently allows merge commits, squash merges, and rebases (`deleteBranchOnMerge` is currently disabled). Delete merged feature branches when done.
- **History safety**: Never force-push `main`, rewrite published history, or commit secrets. Use `--force-with-lease` only on your own branch.
- **Ignored files**: Keep `.gitignore` covering `node_modules`, `dist`, `.turbo`, `coverage`, `.vitest`, `.pureform`, `.env*.local`, and local agent files. Omni-managed ignores are synced with `omni ignore sync`.

### Suggested repository admin settings

Consider configuring these in GitHub repository settings if not already enabled:

- Branch protection / ruleset on `main` requiring status checks `CI Passed` and `verify` (from `.github/workflows/commits.yaml`).
- Enable automatic branch deletion on merge (`deleteBranchOnMerge`).
- Enable secret scanning and push protection.
