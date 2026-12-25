# CLI and codegen

> **Keeping this up to date:** Update this doc, its example paths, and `docs/patterns/README.md` in the same PR when these patterns change.

- **CLI argument parsing**: Parse CLI flags with Node's built-in `parseArgs` from `node:util` (`packages/cli/src/program.ts`) and delegate execution to `@pureform/generate` (`packages/generate/src/generate.ts`).
- **App style registry generation**: Generate target registries via `pureform generate` (or the `@pureform/bundler` Vite plugin), writing `.pureform/<target>/full` and, with `--prune`, `.pureform/<target>/pruned` (`packages/cli/src/generate.ts`, `packages/generate/src/runner.ts`). Build-time icon definitions (`config.icons`, `spec.icons`, and `ThemeOverride.icons`) are lowered to target-native form — CSS custom properties with `mask-image` data URIs for web (`packages/css-lowering/src/icons.ts`) and pre-resolved icon tables for React Native (`packages/rn-adapter/src/icons.ts`) — and unused component-only icons are pruned alongside unused components (`packages/generate/src/usage.ts`).
