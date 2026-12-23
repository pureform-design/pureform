# Bindings and state machines

> **Keeping this up to date:** Update this doc, its example paths, and `docs/patterns/README.md` in the same PR when these patterns change.

- **Component state machines**: Model interactive component behavior with `@zag-js/*` machines wrapped in `@pureform/machines` (`packages/machines/src/index.ts`, `packages/machines/src/skeleton/skeleton.machine.ts`). For Solid 2, use the local Zag adapter in `packages/solid/src/internal/zag/` (`packages/solid/src/internal/zag/machine.ts`).
- **Shared binding primitives**: Place framework-agnostic interaction, indication, controllable state, and slot/part helpers in `@pureform/binding-core` (`packages/binding-core/src/index.ts`, `packages/binding-core/src/indication.ts`) and web-specific shared logic in `@pureform/binding-web` rather than duplicating across framework packages.
- **Framework bindings**: Implement thin framework-specific component layers in `@pureform/solid`, `@pureform/react`, and `@pureform/react-native` (`packages/solid/src/button/`, `packages/react/src/button/`, `packages/react-native/src/`).
