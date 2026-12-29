# Patterns

> **Keeping this up to date:** These docs describe how this repository handles recurring problems today. Update the relevant file, its example paths, and this index in the same PR when a pattern changes; fix or delete stale entries rather than leaving them.

- [Styling and component specs](styling-and-specs.md) — Agnostic styling AST, single-source M3 component specs, target adapters, and anatomy codegen.
- [Bindings and state machines](bindings-and-machines.md) — Zag.js state machines, shared framework-agnostic binding logic, and Solid/React/React Native bindings.
- [CLI and codegen](cli-and-codegen.md) — `commander` + `@commander-js/extra-typings` CLI parsing, `.pureform/` style registry generation, and `pureform.usage.json` library scanning.
- [Testing](testing.md) — Shared Vitest configs, Playwright browser/E2E suites, and fixture ownership.
- [Workspace and dependencies](workspace-and-dependencies.md) — Root catalog vs. `workspace:^` dependencies and Omni package scaffolding.
