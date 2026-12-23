# Styling and component specs

> **Keeping this up to date:** Update this doc, its example paths, and `docs/patterns/README.md` in the same PR when these patterns change.

- **Styling AST & config contract**: Author framework-agnostic tokens, themes, and style definitions using `@pureform/core` (`packages/core/src/index.ts`, `packages/preset/src/pureform.ts`).
- **Single-source component specs**: Define Material 3 component anatomy, variants, and styles once in `packages/preset/src/components/` (`packages/preset/src/components/button.ts`, `packages/preset/src/components/checkbox.ts`) and lower them to targets via `packages/css-adapter/`, `packages/panda-adapter/`, `packages/tailwind-adapter/`, and `packages/rn-adapter/`.
- **Generated anatomy**: Keep component anatomy metadata synchronized by running `omni run -p @pureform/anatomy generate`, which rewrites `packages/anatomy/src/generated.ts` from `@pureform/preset` (avoid: hand-editing `packages/anatomy/src/generated.ts`).
