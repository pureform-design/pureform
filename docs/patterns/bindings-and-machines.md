# Bindings and state machines

> **Keeping this up to date:** Update this doc, its example paths, and `docs/patterns/README.md` in the same PR when these patterns change.

- **Component state machines**: Model interactive component behavior as zero-DOM, platform-agnostic finite state machines in `@pureform/machines` (`packages/machines/src/index.ts`, `packages/machines/src/skeleton/skeleton.machine.ts`) built on `@pureform/fsm-core`, `@pureform/fsm-host`, `@pureform/fsm-behaviors`, and `@pureform/fsm-collections`. Run them through `@pureform/fsm-solid-web` (Solid 2), `@pureform/fsm-react-web` (React web), and `@pureform/fsm-react-native` (React Native), paired with web DOM connectors in `@pureform/binding-web` (`packages/binding-web/src/connect/`).
- **Shared binding primitives**: Place framework-agnostic interaction, indication, controllable state, and slot/part helpers in `@pureform/binding-core` (`packages/binding-core/src/index.ts`, `packages/binding-core/src/indication.ts`) and web-specific shared logic in `@pureform/binding-web` rather than duplicating across framework packages.
- **Framework bindings**: Implement thin framework-specific component layers in `@pureform/solid`, `@pureform/react`, and `@pureform/react-native` (`packages/solid/src/button/`, `packages/react/src/button/`, `packages/react-native/src/`).
