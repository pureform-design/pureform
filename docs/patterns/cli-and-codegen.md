# CLI and codegen

> **Keeping this up to date:** Update this doc, its example paths, and `docs/patterns/README.md` in the same PR when these patterns change.

- **CLI argument parsing**: Parse CLI flags with Node's built-in `parseArgs` from `node:util` (`packages/cli/src/program.ts`) and delegate execution to `@pureform/generate` (`packages/generate/src/generate.ts`).
- **App style registry generation**: Generate target registries via `pureform generate` (or the `@pureform/bundler` Vite plugin), writing `.pureform/<target>/full` and, with `--prune`, `.pureform/<target>/pruned` (`packages/cli/src/generate.ts`, `packages/generate/src/runner.ts`).
