# Tooling

> **Keeping this up to date:** This document describes the tools available in this repository today. Update it in the same PR as any change that adds, removes, or changes a tool, generator, or runtime; fix or delete stale entries rather than leaving them.

## Toolchain

- **Bun** (`bun@1.4.2`, declared in `package.json` `packageManager`): Package manager and script runner (`bun install`, `bun run <script>`, `bun x <bin>`).
- **Node.js** (LTS in CI; Node 26 in Hatsu commit-verify workflow): Used by Hatsu and CLI runtime scripts.
- **TypeScript** (`typescript` `7.1.0-beta` and `@typescript/typescript6` in root `package.json` catalog): Type checking via `bun x tsc`.
- **Vite** (`^8.4.3`) & **Rolldown**: Library and app bundling (`vite build`, `vite`).

## Task runner & workspace management

- **Omni** (`omni`, configured in `workspace.omni.yaml` and `omni/presets/*.omni.yaml`): Monorepo task runner, cache, projection manager, and code scaffolder.
    - `omni run <task>` — Run a task across the workspace (add `-i` for non-interactive output, `-p <project>` to narrow, `-f=failed` to rerun failed tasks).
    - `omni projection sync` / `omni projection status` — Materialize and inspect projected files (`docs/guidelines`, `.agents/skills`).
    - `omni ignore sync` — Sync the omni-managed block in `.gitignore`.
    - `omni generator run ts-package` — Scaffold a new TypeScript package from `omni/generators/ts-package`.

## Quality tools

- **Oxfmt** (`oxfmt.config.ts`, `@pureform/oxfmt-config`): Code formatter (`bun x oxfmt --check` or `bun x oxfmt <paths>`).
- **Oxlint** (`oxlint.config.ts`, `oxlint-tsgolint`, `@pureform/oxlint-config`): Type-aware linter run from the workspace root (`bun x oxlint <project>`).
- **Vitest** (`^5.1.2`, `@pureform/vitest-config`): Unit, integration, component, service, and E2E test runner.
- **Playwright** (`^1.66.0`, via workspace `bun x playwright`; not installed globally on PATH): Chromium browser provider for Vitest browser mode (`bun x playwright install --with-deps chromium`).

## Code generators & release helpers

- **Pureform CLI** (`pureform generate`, `pureform scan`, `packages/cli/`):
    - `pureform generate` generates app style registries into `.pureform/<target>/full` (and `.pureform/<target>/pruned` with `--prune`). Output is generated and git-ignored; do not hand-edit.
    - `pureform scan` scans a library package's source exports and writes `dist/pureform.usage.json` (`--check` verifies an existing manifest is up to date) so consumer apps can keep `prune: true` enabled. Emits convention-based and JSDoc-annotated (`@pureform-*`) wrapper signatures under `exports[subpath].wrappers`; custom `grammar` rules are configured through the `@pureform/bundler` scanner API (`scanPackageUsage` / `pureformScanner`).
- **Anatomy generator** (`omni run -p @pureform/anatomy generate`): Rewrites `packages/anatomy/src/generated.ts` from `@pureform/preset`. Output is committed; regenerate after preset changes rather than editing by hand.
- **Panda CSS codegen** (`panda codegen`, run via project `prepare` tasks in `apps/solid-demo`, `apps/storybook-web`, `tests/panda-fixture`): Generates `styled-system/`. Output is generated; do not hand-edit.
- **Hatsu** (`@hatsu-js/cli` via `bun x hatsu`, configured in `hatsu.config.ts` and locked in `hatsu.config.lock.json`) + **git-cliff** (`git-cliff`, `cliff.toml`): Commit verification, release PRs, changelog generation, and CI workflow generation.
    - `bun run hooks:install` — Install the Hatsu `commit-msg` git hook.
    - `bun x hatsu config resolve && bun x hatsu config sync && bun x hatsu ci generate --write` — Update `hatsu.config.lock.json`, `cliff.toml`, and Hatsu-managed `.github/workflows/*.yaml` after editing `hatsu.config.ts`. Do not hand-edit generated files.
- **Package build script** (`bun run build:packages` → `packages/release/src/build-packages.ts`): Release build helper for publishable packages.

## Environment & confirmed CLIs

- **Local env overrides**: `.env.local` / `.env.*.local` (git-ignored) for machine-specific settings such as `CHROMIUM_PATH`.
- **Confirmed CLIs on this machine**: `bun`, `node`, `npm`, `omni`, `gh`, `git-cliff`, `docker`.
