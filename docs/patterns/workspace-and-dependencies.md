# Workspace and dependencies

> **Keeping this up to date:** Update this doc, its example paths, and `docs/patterns/README.md` in the same PR when these patterns change.

- **External dependency versions**: Declare shared external dependencies in the root `package.json` `catalog` and reference them as `"catalog:"` in package manifests (`package.json`, `packages/cli/package.json`).
- **Internal workspace dependencies**: Reference `@pureform/*` packages directly with `"workspace:^"` in each package's `package.json` (avoid: putting `workspace:^` entries in the root `catalog`, which Bun cannot resolve when workspace dependencies change in the same install).
- **Scaffolding new packages**: Create new TypeScript packages with `omni generator run ts-package` (`omni/generators/ts-package`) rather than copying an existing package directory by hand.
