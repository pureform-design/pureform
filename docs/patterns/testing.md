# Testing

> **Keeping this up to date:** Update this doc, its example paths, and `docs/patterns/README.md` in the same PR when these patterns change.

- **Shared Vitest configs**: Merge the appropriate `@pureform/vitest-config` subpath (`unit`, `component`, `integration`, `service`, `e2e`, `browser-warmup`) into each package's `vitest.config.*.ts` (`packages/vitest-config/README.md`, `omni/presets/ts-vite.omni.yaml`).
- **Test file naming**: Use `*.spec.ts` / `*.test.ts` for unit tests, `*.component.spec.tsx` for browser component tests, and `*.e2e.test.ts` for end-to-end suites (`packages/solid/src/provider.component.spec.tsx`, `packages/preset/src/pureform.spec.ts`).
- **Shared browser & E2E suites**: Run cross-target browser suites in `tests/component-suites` and `tests/browser-e2e-tests` against `tests/panda-fixture` (avoid: coupling shared suites to `apps/solid-demo`, which has its own smoke test).
