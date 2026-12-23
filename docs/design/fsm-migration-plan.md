# FSM Migration Plan (Replacing Zag.js)

Status: proposed.
Architecture & contracts: [fsm-architecture.md](./fsm-architecture.md).

Zag and the new `fsm-*` stack run side-by-side per subpath (`@pureform/machines/<name>`) until Phase 5, keeping `tests/component-suites` green after every PR.

## 1. Machine Inventory (39 Total)

| Category | Count | Machines |
| --- | --- | --- |
| Custom-authored (on `@zag-js/core`) | 8 | `button`, `navigation`, `ripple`, `skeleton`, `snackbar`, `table`, `text-field`, `time-picker` |
| Zag-wrapped — POC | 2 | `checkbox`, `select` (paired with `button` in Phase 1) |
| Zag-wrapped — Simple / Medium | 18 | `switch`, `radio-group`, `button-group`, `tabs`, `accordion`, `rating-group`, `paginator`, `stepper`, `avatar`, `clipboard`, `presence`, `dialog`, `popover`, `tooltip`, `toast`, `selection-list`, `pin-input`, `tags-input` |
| Zag-wrapped — Complex | 11 | `menu`, `combobox`, `slider`, `splitter`, `carousel`, `number-input`, `file-upload`, `tree-view`, `color-picker`, `date-input`, `date-picker` |

## 2. Test Coverage Audit

Audited across `packages/machines` (31 specs), `tests/component-suites` (30 cross-cutting Playwright suites), `packages/react` (77 specs), `packages/solid` (82 specs), `packages/react-native` (62 specs), and `tests/browser-e2e-tests` (15 specs).

| Layer | Verdict | What exists today | Gaps to fill before/during migration |
| --- | --- | --- | --- |
| **React & Solid (`tests/component-suites` + adapter specs)** | **Sufficient as parity oracle** (with minor runner additions) | Shared Playwright suites run against **both** React and Solid across `css`/`panda`/`tailwind` for `accessibility` (`axe-core`), `controllable`, `direction` (LTR/RTL), `forms`, `indication`, `keyboard`, `overlays`, and `server-rendering`, plus 77 React / 82 Solid component specs. | Add Phase 0 runner tests for **React 19 StrictMode** double-effects (`fsm-react-utils`), **Solid 2 fine-grained signal isolation** (`fsm-solid`), **consumer `preventDefault()` cancellation**, and **Shadow DOM / duplicate-ID ref binding** (`fsm-web`). |
| **Machine unit tests (`packages/machines/src`)** | **Insufficient** | 24 of 39 machines have specs (and all run via `@zag-js/vanilla` in a browser); **15 machines have zero machine-level specs** (`avatar`, `checkbox`, `clipboard`, `color-picker`, `date-input`, `date-picker`, `number-input`, `pin-input`, `popover`, `radio-group`, `splitter`, `switch`, `tabs`, `tooltip`, `tree-view`; `accordion`/`tree-view` share only `expandable.spec.ts`). | Require **pure Node headless unit specs** (transitions, guards, `bindable`, `computed`, fake ports, edge cases) for every machine before removing its `@zag-js/*` wrapper. |
| **React Native (`packages/react-native/src`)** | **Partially sufficient** | 62 specs including grouped suites (`components` 84 tests, `overlays` 48, `date-pickers` 27, `a11y-roles` 13, `selection-components` 10, `no-dom.spec.ts`). **`tests/component-suites` does NOT run against React Native.** | Before migrating each batch, add missing behavioral/interaction/a11y specs for lightly-covered RN components (`checkbox`, `switch`, `radio-group`, `popover`, `tooltip`, `toast`, `file-upload`, `tags-input`, `splitter`, `select`, `combobox`, `pin-input`) so RN has parity protection before deleting its ad-hoc hooks. |

### Pre-Migration Test Rule (Applied to Every Machine in Phases 1–4)
1. **Baseline first**: Verify existing React/Solid (`tests/component-suites`) and `packages/react-native` specs pass on the current Zag/RN implementation; if RN lacks behavioral tests for that component, add them *before* refactoring so they prove behavioral preservation.
2. **Headless machine suite**: Write pure-Node `fsm-core` unit tests covering all states, guards, controllable props, and port calls.
3. **Update machine identity & harness specs**: When migrating a Zag-wrapped machine, replace its Zag object-identity assertions in `packages/machines/src/index.spec.ts` with behavioral checks (while retaining identity checks for machines not yet migrated), and port its `packages/machines/src/testing/vanilla.ts` specs to the headless `fsm-core` runner.
4. **Swap & verify**: Switch React, Solid, and React Native to the new machine and re-run headless machine specs, `tests/component-suites` (React + Solid), `packages/react-native` specs, and `platform-boundaries.spec.ts`.

## 3. Phases

### Phase 0: Core Engine, Framework Runners & Shared Port Drivers
- Scaffold `@pureform/fsm-core`, `@pureform/fsm-web`, `@pureform/fsm-solid`, `@pureform/fsm-react-utils`, `@pureform/fsm-react`, `@pureform/fsm-react-native`.
- Implement `fsm-core` runtime, `collection`, and headless test harness with full unit tests.
- Implement `fsm-solid` (Solid 2 signals), `fsm-react-utils` (React 19 StrictMode-safe `useMachine`), `fsm-react`, and `fsm-react-native`.
- Implement shared web port drivers in `fsm-web` (focus trap, roving focus, dismissable layer, scroll lock, floating positioning, pointer capture, form reset/fieldset moved from `packages/machines/src/form/`).
- Implement shared native port drivers in `fsm-react-native` (`Modal` dismiss, `useExclusiveDropdown`, `measureInWindow`, `AccessibilityInfo`, gestures, hardware keys).
- **Validation gate**: Zero-DOM `tsc` check on `fsm-core` and `fsm-react-utils`; unit tests for all runners (including React StrictMode double-mount and Solid 2 fine-grained signal isolation).

### Phase 1: Vertical Slice Proof-of-Concept (3 Machines × 3 Adapters)
Migrate 3 representative machines end-to-end across React, Solid, and React Native to lock in API ergonomics before scaling:
1. **`checkbox`** — controllable form control + `InteractionSource` + web fieldset/reset + RN `Pressable`.
2. **`button`** — already custom-authored; validates `InteractionEmitter` and press/hover/focus/toggle parity.
3. **`select`** — complex overlay + collection + highlight/typeahead + floating web menu + RN `Modal` (eliminates the largest Zag monkey-patch in `packages/machines/src/select.ts`).
- **Validation gate**: All existing `tests/component-suites` specs for `checkbox`, `button`, and `select` pass identically across React and Solid (CSS/Panda/Tailwind), `packages/react-native` specs for the same components pass on React Native, and `packages/machines/src/index.spec.ts` replaces the `checkbox`/`select` Zag identity assertions with behavioral checks while retaining identity checks for unmigrated machines.

### Phase 2: Remaining 7 Custom-Authored Machines
Migrate pureform's own machines off `@zag-js/core` and separate `.dom.ts` into `fsm-web` / `binding-web`:
- `table`, `skeleton`, `navigation`, `snackbar`, `text-field`, `time-picker`, `ripple`.
- Wire React Native components to these shared machines (replacing ad-hoc RN hooks where duplicated).
- **Validation gate**: Headless machine unit tests, `tests/component-suites` (React and Solid), and `packages/react-native` specs all pass.

### Phase 3: Simple & Medium Zag-Wrapped Machines (18 Machines)
Migrate in two focused batches, one PR per machine or small group:
- **Batch 3A — Toggles, Selection & Indicators (10)**:
  `switch`, `radio-group`, `button-group`, `tabs`, `accordion`, `rating-group`, `paginator`, `stepper`, `avatar`, `clipboard`.
- **Batch 3B — Overlays, Presence, Lists & Inputs (8)**:
  `presence`, `dialog`, `popover`, `tooltip`, `toast`, `selection-list`, `pin-input`, `tags-input`.
- Per-machine workflow:
  1. Write agnostic machine + semantic API + headless Node unit specs, and replace the machine's Zag identity assertions in `packages/machines/src/index.spec.ts`.
  2. Wire web connector (`binding-web`) and switch `@pureform/react` + `@pureform/solid`.
  3. Switch `@pureform/react-native` to the shared machine and delete duplicated RN state logic.
  4. Remove that machine's `@zag-js/*` dependency from `packages/machines/package.json`.
- **Validation gate**: Headless machine specs, `tests/component-suites` (React and Solid), and `packages/react-native` specs pass for each migrated component.

### Phase 4: Complex Zag-Wrapped Machines (11 Machines)
Tackle after all shared port drivers are battle-tested in Phases 1–3:
- **Overlays & Menus (2)**: `menu` (submenus, context trigger), `combobox` (autocomplete + search view).
- **Pointer / Drag / Layout (3)**: `slider`, `splitter`, `carousel`.
- **Rich Inputs & Trees (6)**: `number-input`, `file-upload`, `tree-view`, `color-picker`, `date-input`, `date-picker` (continuing to use `@internationalized/date`).
- **Validation gate**: Headless machine specs, `tests/component-suites` (React and Solid, including Playwright keyboard/pointer/RTL suites), and `packages/react-native` specs pass.

### Phase 5: Decommission Zag & Harden Platform Boundaries
- Port or retire every remaining spec importing `packages/machines/src/testing/vanilla.ts` (including shared-helper specs such as `form`, `interaction`, and `zag-form`) and remove `@zag-js/vanilla` from `packages/machines/package.json` and Vitest config before deleting the vanilla harness.
- Remove all remaining `@zag-js/*` entries from `packages/machines`, `packages/react`, `packages/solid`, and root `package.json` catalog.
- Delete obsolete Zag glue:
  - `packages/solid/src/internal/zag/`
  - `packages/machines/src/zag-form.ts`
  - `packages/machines/src/testing/vanilla.ts`
  - `packages/vitest-config/src/zag.ts` (and `zagOptimizeDeps` references in Vitest configs)
- Update `packages/release/src/platform-boundaries.spec.ts`:
  - Add `fsm-core` and `machines` to the strictly portable zero-DOM package checks.
  - Add `fsm-react-utils` to zero-DOM / no-web checks.
  - Add `fsm-web`, `fsm-solid`, `fsm-react` to the web-forbidden set for `react-native` and `rn-adapter`.
  - Add a **workspace-wide prohibition** checking every workspace package (both manifests and source imports, including web packages) so `@zag-js/*` cannot be reintroduced anywhere in the repo.
- Update `docs/design/component-architecture.md` and `packages/machines/README.md`.

## 4. Risks & Mitigations

| Risk | Mitigation |
| --- | --- |
| **WAI-ARIA, keyboard, focus-trap, or IME regressions** | Treat `tests/component-suites` (React & Solid Playwright suites) and `packages/react-native` specs as the parity oracle for every migrated machine; close RN behavioral gaps and add headless unit specs before swapping adapters. |
| **Solid 2 over-subscription / reactive-node budget regressions** | Back `state` and each `context` key with individual Solid signals in `fsm-solid`; verify Solid's reactive-node budget tests in Phase 1. |
| **React 19 StrictMode double-effect bugs** | Centralize lifecycle handling in `fsm-react-utils` with explicit StrictMode mount/unmount/remount unit tests so both React Web and React Native stay immune. |
| **Migration stalling on complex widgets (`date-picker`, `menu`, `combobox`)** | Defer them to Phase 4 so 70%+ of components and all shared port drivers land early with immediate RN parity benefits. |
| **Bundle bloat during dual-engine transition** | `@pureform/machines` is already exported per subpath; migrating one machine at a time immediately removes its `@zag-js/*` package from consumer bundles. |
