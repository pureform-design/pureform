# Agnostic FSM Architecture and Platform Bindings

Status: proposed.
Implementation plan: [fsm-migration-plan.md](./fsm-migration-plan.md).

## 1. Problem Statement

`@pureform/machines` currently holds **39 component machines** — **8 custom-authored** (`button`, `navigation`, `ripple`, `skeleton`, `snackbar`, `table`, `text-field`, `time-picker`) and **31 Zag-wrapped** (`accordion` through `tree-view`).

Because Zag.js couples state machines directly to the DOM (`Scope.getById`/`getDoc`/`getWin`, `addDomEvent`, `trackDismissableElement`, `getComputedStyle`, and HTML/ARIA `connect` prop getters):

1. **React Native cannot share machines.** `packages/release/src/platform-boundaries.spec.ts` classifies `@zag-js/*` as a web runtime and enforces zero DOM globals (`lib: ["lib.esnext.d.ts"], types: []`) on portable packages. As a result, `@pureform/react-native` only imports 10 pure helper files from `@pureform/machines` and re-implements widget state ad-hoc with React hooks (`useControllable`, `MenuKeys`, `useExclusiveDropdown`, etc.).
2. **Framework & DOM workarounds accumulate.** `@pureform/solid` vendors a Solid 2 port of `@zag-js/solid` (`packages/solid/src/internal/zag/`), `@pureform/machines` monkey-patches Zag internals (`select.ts`, `dialog.ts`, `zag-form.ts`), and `packages/vitest-config/src/zag.ts` exists solely to pre-bundle `@zag-js/*` in Vite browser tests.
3. **Behavioral drift across adapters.** Fixes to keyboard navigation, highlight/typeahead, controlled/uncontrolled semantics, or dismiss behavior have to be made separately for web (Zag) and React Native.

## 2. Goals & Non-Goals

### Goals
- **One behavioral source of truth across all three adapters** (`@pureform/react`, `@pureform/solid`, `@pureform/react-native`).
- **DOM-agnostic machines.** Promote `@pureform/machines` into the strictly portable tier in `platform-boundaries.spec.ts` (compiles with `lib: ["lib.esnext.d.ts"], types: []`, zero DOM globals, zero framework imports).
- **Composable, symmetrical `fsm-*` package stack** matching pureform's existing `animate-*` triad (`animate-core` / `animate-web` / `animate-react-native`).
- **Fine-grained reactivity on Solid 2 and StrictMode-safe concurrency on React 19 / React Native.**

### Non-Goals
- Rewriting component styling, anatomy, or build-time adapter codegen (`@pureform/styling`, `@pureform/anatomy`, `*-adapter`).
- Implementing full SCXML or general-purpose actor systems (unlike XState v5, the engine only needs UI widget statechart primitives).
- Breaking public component props or ARIA/data-attribute wire contracts tested by `tests/component-suites`.

## 3. Package Architecture

```
                  @pureform/fsm-core  (portable, zero deps)
                   /       │        \
                  /        │         \
    @pureform/machines     │          \
    (portable, 39          │           \
     component FSMs)       ▼            ▼
                  @pureform/fsm-web   @pureform/fsm-react-utils
                  (DOM port drivers)  (shared React runner, portable)
                    /           \             /             \
                   ▼             ▼           ▼               ▼
      @pureform/fsm-solid  @pureform/fsm-react    @pureform/fsm-react-native
      (Solid 2 signals +   (React runner +        (React runner +
       DOM normalizer)      fsm-web + DOM norm.)   RN port drivers + RN norm.)
             │                   │                         │
             ▼                   ▼                         ▼
      @pureform/solid     @pureform/react         @pureform/react-native
```

### Package Responsibilities & Dependency Boundaries

| Package | Platform Tier | Direct Workspace Deps | Peer Deps | Responsibility |
| --- | --- | --- | --- | --- |
| `@pureform/fsm-core` | Portable (zero DOM) | none | none | Pure statechart runtime (`createMachine`, `bindable`, `computed`, `watch`/`track`, typed effect `ports`, `collection`, headless test runner). |
| `@pureform/fsm-web` | Web (framework-free) | `fsm-core` | none | Browser port implementations: focus trap, roving tabindex, dismissable layer (no forced `getComputedStyle` reflow), scroll lock, floating positioning, form reset & fieldset tracking, pointer capture, clipboard, DOM event helpers (`claimEvent`, `isOwnFocusEvent`), generic web prop normalization. |
| `@pureform/fsm-solid` | Web + Solid 2 | `fsm-core`, `fsm-web` | `solid-js`, `@solidjs/web` | Solid 2 fine-grained `useMachine` (per-key signals, `createMemo`, `onSettled`, `onCleanup`) wired to `fsm-web` + Solid JSX prop normalizer. Replaces `packages/solid/src/internal/zag/`. |
| `@pureform/fsm-react-utils` | Portable + React (zero DOM) | `fsm-core` | `react` | Shared React `useMachine` (`useSyncExternalStore`, `useEffect`, React 19 StrictMode double-effect safety, prop/ref syncing, snapshot caching). Zero `react-dom` or `react-native` imports. |
| `@pureform/fsm-react` | Web + React | `fsm-core`, `fsm-web`, `fsm-react-utils` | `react`, `react-dom` | Web React `useMachine` wired to `fsm-web` + React DOM JSX prop normalizer (`className`, `htmlFor`, synthetic event casing). Replaces `@zag-js/react` and `packages/react/src/machine.ts`. |
| `@pureform/fsm-react-native` | Native + React | `fsm-core`, `fsm-react-utils` | `react`, `react-native` | Native `useMachine` wired to RN port drivers (`Modal` dismiss, `useExclusiveDropdown`, `measureInWindow` anchoring, `AccessibilityInfo` focus, gesture/pointer capture, hardware keyboard handlers) + RN prop normalizer. |
| `@pureform/machines` | Portable (zero DOM) | `fsm-core`, `binding-core`, `anatomy` | none | All 39 pure component machines, semantic APIs (`createApi`), and pure `*.logic.ts` utilities. |

### Per-Component Web & Native Prop Connectors
- `@pureform/fsm-web` stays **component-agnostic** (paralleling `@pureform/animate-web`).
- Per-component web prop builders (mapping a machine's semantic API + `@pureform/anatomy` parts → HTML/ARIA props) live in `@pureform/binding-web` (shared by `@pureform/react` and `@pureform/solid`).
- Per-component native prop builders live in `@pureform/react-native` (using `@pureform/fsm-react-native`).

## 4. Core Engine Design (`@pureform/fsm-core`)

A purpose-built lightweight engine (~450–600 LOC, zero external runtime dependencies) modeled on XState v5 / Zag's `createMachine`, tailored for UI widgets, fine-grained reactivity, and eliminating known Zag.js pain points:

1. **Statechart primitives & synchronous transitions**:
   - Hierarchical states, guarded transitions, `entry` / `exit` actions, `effects` with cleanup functions, `computed` derived getters, `refs` (imperative non-reactive storage), and `watch` / `track` reactive observers.
   - **Synchronous transitions by default** (with FIFO queuing for re-entrant sends during a transition). Unlike Zag's `queueMicrotask` dispatch, synchronous transitions preserve browser `event.preventDefault()`, input caret stability, and synchronous focus handoff, while eliminating `settle()` test flakes and Solid's `readingLatest()` workaround.
2. **First-class controllable `bindable` context & memoized `computed`**:
   - Controlled when `value !== undefined`, uncontrolled otherwise (`defaultValue`); `onChange` fires only on user/machine-driven changes, never on controlled prop echo.
   - Props are passed by reference (`Object.is` equality by default, optional `isEqual`) — no object cloning, eliminating `WeakMap` identity hacks like `button.machine.ts`'s `sourceKey`.
   - Derived values live in memoized `computed` (backed by `createMemo` in Solid 2) rather than being bounced back through `watch` + `context.set` (which caused double-renders in Zag's `select`).
   - Framework runners plug in their own `BindableStorage` backend:
     - **Solid 2 (`fsm-solid`)**: each context key and `state` is its own Solid signal so reading `api().open` never subscribes to `api().highlightedValue`.
     - **React / RN (`fsm-react-utils`)**: versioned store subscribed via `useSyncExternalStore` with memoized snapshots.
3. **Composable Behavior Modules** *(inspired by Vercel `ui-sdk`)*:
   - Extract recurring widget behaviors into reusable, composable modules over shared machine state instead of duplicating them inside every machine: `withRovingFocus`, `withTypeahead`, `withHighlight`, `withDismissable`, `withPresence`, and `withInteraction` (emitting directly to `@pureform/binding-core/interaction`'s `MutableInteractionSource` with zero `EventTarget`/`HTMLElement` types).
   - Provide a portable `collection` module (replacing `@zag-js/collection`) for list/grid/tree navigation, filtering, grouping, and non-reactive `selectedItemMap` memory.
4. **Ref-Based Part Binding & Typed Effect Ports** *(combining `ui-sdk`'s bind/unbind with platform-neutral ports)*:
   - **Pure render projection (SSR-safe)**: `createApi(service)` and slot prop getters perform zero DOM reads or writes.
   - **Ref-based `bind`/`unbind` instead of `document.getElementById(scope.id)`**: Parts attach via ref callbacks (`PartHandle`), eliminating Shadow DOM failures, duplicate-ID collisions, SSR hydration mismatches, and matching React Native's ref-only view model.
   - **Typed Effect Ports**: Machines declare platform capabilities (`focus`, `dismissLayer`, `timer`, `measure`, `position`, `pointerCapture`, `formControl`, `clipboard`, `presence`, `liveAnnounce`). `fsm-web` and `fsm-react-native` supply concrete drivers; unit tests inject fakes for microsecond pure-Node tests.
   - **Explicit async port outcomes**: Async ports (e.g., `clipboard.write`) settle via explicit resolved/rejected events rather than optimistic state flips or unhandled promise rejections.
5. **Semantic API & Consumer-First Event Composition** *(inspired by Vercel `ui-sdk`)*:
   - `createApi(service)` returns pure derived state, semantic commands (`toggle()`, `select(v)`, `pressStart(origin)`, `typeahead(char)`), and semantic accessibility descriptors (`role`, `checked`, `expanded`, `selected`, `current`, `disabled`).
   - Platform prop mergers run **consumer event handlers before built-in handlers**, honoring `preventDefault()` (or a platform cancellation flag) to cancel the machine transition cleanly, with documented attribute precedence for managed ARIA/data props and automatic `class`/`style`/`ref` merging.

## 5. Zag.js Pain Points & Vercel `ui-sdk` Lessons Addressed

| Pain point / Lesson | Source | How `fsm-*` solves it by design |
| --- | --- | --- |
| Forced `getComputedStyle` reflow & `body.style.pointerEvents` mutation on overlay open | `packages/machines/src/dialog.ts` | `fsm-web`'s `dismissLayer` tracks the open layer stack in JS without reading computed `z-index` or mutating `document.body`. |
| Double-render `watch` cascades for derived selection state | `packages/machines/src/select.ts` | Memoized `computed` + non-reactive `refs` for selection memory; no `watch` → `context.set` bounce. |
| Microtask `send()` breaking `preventDefault()`, caret position & tests | `packages/solid/src/internal/zag/machine.ts` | Synchronous transitions with re-entrant FIFO queue. |
| Prop cloning breaking reference identity | `packages/machines/src/button/button.machine.ts` | Reference-preserving props with `Object.is` comparison. |
| Broken `<fieldset disabled><legend>` & unwanted form reset | `packages/machines/src/zag-form.ts` | Spec-compliant `formControl` port in `fsm-web`; bindings own form reset explicitly. |
| `animationcancel` from enter animation unmounting an exiting overlay | `packages/machines/src/presence.ts` | `presence` port tracks exit animations strictly by exit name / Reanimated token and waits for all exit animations to finish. |
| Optimistic clipboard state & unhandled rejections | `packages/machines/src/clipboard.ts` | Async port outcome events (`COPY.WRITTEN` / `COPY.FAILED`) with fallback in `fsm-web`. |
| `document.getElementById` DOM lookups & monolithic `connect()` | Zag `Scope` + `vercel-labs/ui` (`ui-sdk`) | Pure render projection + ref-based `bind`/`unbind` + consumer-first `preventDefault()` event composition + composable behavior modules — extended to be **DOM-agnostic** (unlike `ui-sdk`, whose core types still reference `HTMLElement` and web events). |

## 6. Platform Boundary Rules

Once migration completes, `packages/release/src/platform-boundaries.spec.ts` enforces:
- `fsm-core` and `machines` compile with `lib: ["lib.esnext.d.ts"], types: []` (zero DOM globals) and import no web package, web runtime, or UI framework.
- `fsm-react-utils` compiles with zero DOM globals and imports no web package or `react-dom`.
- `react-native`, `rn-adapter`, and `fsm-react-native` cannot acquire `fsm-web`, `fsm-solid`, `fsm-react`, `binding-web`, or `react-dom` transitively.
- `@zag-js/*` is removed from production dependencies and forbidden from re-entering the workspace.
