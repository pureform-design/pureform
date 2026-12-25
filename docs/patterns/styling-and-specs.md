# Styling and component specs

> **Keeping this up to date:** Update this doc, its example paths, and `docs/patterns/README.md` in the same PR when these patterns change.

- **Styling AST & config contract**: Author framework-agnostic tokens, themes, icons, and style definitions using `@pureform/core` (`packages/core/src/index.ts`, `packages/preset/src/pureform.ts`, `packages/preset/src/icons.ts`).
- **Single-source component specs**: Define Material 3 component anatomy, variants, default icon roles (`icons: { role: iconRef("name") }`), and styles once in `packages/preset/src/components/` (`packages/preset/src/components/button.ts`, `packages/preset/src/components/snackbar.ts`) and lower them to targets via `packages/css-adapter/`, `packages/panda-adapter/`, `packages/tailwind-adapter/`, and `packages/rn-adapter/`. Preset component icon roles reference semantic names from `materialIcons` (`packages/preset/src/icons.ts`), so custom configs composing individual preset components must include `icons: materialIcons` (or define the referenced semantic icon names).
- **Generated anatomy**: Keep component anatomy metadata (slots, variants, data attributes, and icon roles) synchronized by running `omni run -p @pureform/anatomy generate`, which rewrites `packages/anatomy/src/generated.ts` from `@pureform/preset` (avoid: hand-editing `packages/anatomy/src/generated.ts`).
