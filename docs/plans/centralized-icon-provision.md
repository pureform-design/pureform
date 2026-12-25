# Plan: Centralized Optional Icon Provision

> **Temporary working document.** Delete this file when the work completes, after moving lasting details to decision records (`docs/decisions/centralized-icon-provision.md`), code comments, and docs (`docs/patterns/`, `docs/tooling.md`, package READMEs).

## Assessment

- **Kind:** Large
- **Risk tier:** High
- **Four questions:**
    1. _How much changes:_ ~12 packages (`core`, `preset`, `anatomy`, `styling`, `styling-web`, `css-lowering`, `css-adapter`, `panda-adapter`, `tailwind-adapter`, `rn-adapter`, `generate`, `binding-core`, `binding-web`, `react`, `solid`, `react-native`) and ~27–28 components per framework currently importing `glyphs.tsx` / text glyphs.
    2. _How much is unknown:_ Moderate after design alignment; remaining technical risk is concentrated in CSS `mask-image` lowering (data-URI encoding, `[data-pf-filled]` switching, RTL mirroring, Panda/Tailwind parity) and RN `engine.svg` vs. `Glyph` fallback rendering.
    3. _How hard to undo:_ Hard once published (public contracts on `CoreConfig`, `BaseComponentSpec`, `ThemeOverride`, `.pureform/` output format, `@pureform/styling` registry types, and `PureformProvider`). Keeping everything strictly optional and additive makes every rollout step reversible before release.
    4. _People & time:_ Solo or split along package boundaries once contracts freeze; multi-slice work over several sessions.
- **Main unknowns:**
    - Exact CSS `mask-image` selector interaction with `[data-pf-filled]`, `data-theme`, and RTL `mirror` across `css-adapter`, `panda-adapter`, and `tailwind-adapter`.
    - Whether `rn-adapter/svg` already exposes a lightweight SVG `<Path>` helper or needs a small icon renderer hook on `MotionEngine`.
    - Optimal pruning strategy in `@pureform/generate` so unused semantic icons are dropped when `pruneTokens` / component allow-lists are active.
- **Execution shape:** Solo through Step 1 (contracts + thin end-to-end prototype slice on `snackbar` and `toast` across all three frameworks). Once Step 1 proves the contracts and lowers risk, framework migrations (Steps 3–5) can run as independent bounded slices with one integrating agent running broad checks.
- **Checks:** Scoped non-interactive checks (`omni -i run ... -p <project>`) after every step; independent review required at High risk; full local integration run once all slices land.
- **Next step:** Begin Step 1 (thin end-to-end slice) once this plan is approved.
- **What would trigger re-scoping:** Requiring breaking changes to existing component icon props (e.g. `closeIcon`), making `react-native-svg` a mandatory dependency, or redesigning `@pureform/icons-*` adapters.

---

## Goal & Definition of Done

Enable optional, centralized icon provision across Pureform so that:

1. Components declare their icon roles in `defineComponent` / `defineSlotComponent` (`BaseComponentSpec.icons`), referencing semantic icons in `CoreConfig.icons` via `pf.icon(name)` / `iconRef(name)` or providing local portable `icon(path, opts)` values, with optional `slot`, `mirror`, and `$meta` metadata.
2. Named themes (`ThemeOverride.icons` and `ThemeOverride.components[name].icons`) can override portable icon data at build time.
3. Codegen (`@pureform/generate` + target adapters) lowers icons into each target's fastest native form:
    - **Web (`css`, `panda`, `tailwind`):** CSS custom properties (`--pf-icon-*`) + `mask-image: url("data:image/svg+xml,...")`, with `[data-theme="..."]` overrides and CSS-level `filledPath` / `currentColor` / `1em` handling.
    - **React Native (`@pureform/rn-adapter`):** Pre-resolved flat `O(1)` lookup tables in `.pureform/rn/` supporting `engine.svg` (`react-native-svg`) and non-SVG `Glyph` fallbacks.
4. Runtime `<PureformProvider icons={...}>` lets users override semantic or component-scoped icons with **any framework-native icon** (components, JSX/elements, render functions, `@pureform/icons-*` adapters, or `ResolvedIcon`), with nested provider merging and zero unnecessary re-renders.
5. All ~27–28 built-in components across `@pureform/react`, `@pureform/solid`, and `@pureform/react-native` resolve their default icons through this system while preserving 100% backward compatibility for per-instance icon props and registry-less fallback rendering.

### Worked Example (Executable Acceptance Fixture)

The finished system must pass automated tests exercising this exact end-to-end scenario:

- **Happy path:**
    - `CoreConfig.icons` defines semantic icons (`close`, `info`, `success`, `warning`, `error`, `loading`, `firstPage`, `chevronStart`, `chevronEnd`, `lastPage`, `copy`, `check`) with SVG `path` and RN `fallback` text.
    - `snackbar` declares `icons: { close: pf.icon("close") }`.
    - `toast` declares 6 icon roles (`info`, `success`, `warning`, `error`, `loading`, `close`) sharing the `icon` and `closeTrigger` slots.
    - `paginator` declares 4 icon roles with `{ value: pf.icon(...), slot: ..., mirror: true }`.
    - `copyButton` (composite in `composites.ts`) declares `icons: { copy, copied }` mapping to semantic `copy` and `check`.
    - Running `@pureform/generate` produces:
        - Web (`css`, `panda`, `tailwind`): `--pf-icon-*` vars and `mask-image` rules in generated CSS + typed `IconRegistry` and `ComponentRegistry[name].icons` in `registry.d.ts`.
        - Native (`native`): pre-resolved icon tables in `.pureform/rn/` + matching `registry.d.ts`.
    - Rendering `<Snackbar>`, `<Toast>`, `<Paginator>`, and `<CopyButton>` with no icon props renders the build-time icons natively in React, Solid, and React Native (`animated` fallback glyph and `animatedSvg` vector path).
- **Complexities:**
    - Named `ThemeOverride` (`themes.sharp`) overrides `icons.close` and `components.toast.icons.success`:
        - On web, switching `<PureformProvider theme="sharp">` updates the rendered icon purely via CSS with **0 component re-renders**.
        - On RN, switching `theme="sharp"` switches to the pre-resolved `sharp` icon table entry.
    - Nested `<PureformProvider icons={{ close: CustomClose, components: { snackbar: { close: SnackbarClose } } }}>`:
        - `Snackbar` renders `SnackbarClose` (component override > semantic override).
        - `Toast` renders `CustomClose` (semantic override > build-time default).
        - An inner `<PureformProvider icons={{ close: InnerClose }}>` overrides `Toast`'s close icon while inheriting `SnackbarClose` from the outer provider.
    - Instance prop `<Snackbar closeIcon={<InstanceClose />} />` beats all provider, theme, and config overrides.
    - Passing `adaptLucide(X)` or a custom `({ filled, size, color }) => ...` component to `PureformProvider.icons` receives live `IconRenderProps` from `useIconStyle()`.
- **Edge cases:**
    - `defineConfig()` throws `ConfigPathError` on `pf.icon("nonexistent")` and `AliasCycleError` on cyclic icon refs (`a -> b -> a`), and throws when `slot` names a slot not in `spec.slots`.
    - Component rendered with no `icons` in config (or fake test registry without icons) falls back cleanly to built-in default glyphs without throwing.
    - React Native non-SVG engine (`engine.svg === false`) rendering an `IconNode` that omits `fallback` renders `null` cleanly (never passing `undefined` to `<Glyph />`) and emits a single dev-mode `warnOnce` warning.
    - Pruned build (`narrowConfig` / `components: ["snackbar"]`, `themes: ["sharp"]`) drops icons only reachable by excluded components or excluded themes.
    - SSR + hydration in React and Solid produces zero hydration mismatches for both CSS-backed build-time icons and runtime provider overrides.
    - RTL (`dir="rtl"`) mirrors icons with `mirror: true` (declared explicitly or inherited from slot anatomy).

---

## Scope

### In Scope

- `@pureform/core`: `IconNode`, `IconRefNode`, `IconDeclaration`, `ComponentIconEntry`, `icon()`, `iconRef()`, `CoreConfig.icons`, `BaseComponentSpec.icons`, `ThemeOverride.icons`, `typed()` `pf.icon()`, `validateConfig()`, `mergeConfigs()`.
- `@pureform/preset`: `materialIcons` preset definitions and `icons` declarations on all preset component specs that render default icons.
- `@pureform/anatomy`: `IconAnatomy`, `deriveAnatomy()` emission, regenerated `packages/anatomy/src/generated.ts`, and composite icon declarations in `packages/anatomy/src/composites.ts`.
- `@pureform/styling` & `@pureform/styling-web`: `IconRegistry`, `ComponentRegistry[name].icons`, optional registry icon metadata/tables.
- `@pureform/css-lowering`, `@pureform/css-adapter`, `@pureform/panda-adapter`, `@pureform/tailwind-adapter`: CSS-native `--pf-icon-*` + `mask-image` emission (base + `[<themeAttribute>="<name>"]` + `filledPath` state).
- `@pureform/rn-adapter`: Pre-resolved RN icon tables in `.pureform/rn/` + `MotionEngine` SVG/Glyph rendering support.
- `@pureform/generate`: `ComponentShape.icons`, `registry.d.ts` augmentation (`IconRegistry`), icon pruning alongside `narrowConfig`, `OUTPUT_FORMAT` bump.
- `@pureform/binding-core`, `@pureform/binding-web`, `@pureform/react`, `@pureform/solid`, `@pureform/react-native`: `IconContext`, `PureformProvider.icons`, `useIcon()`, and migration of all ~27–28 default-icon components.
- Docs: update `docs/patterns/styling-and-specs.md`, `docs/patterns/cli-and-codegen.md`, `docs/patterns/bindings-and-machines.md`, `docs/tooling.md`, and affected package READMEs.

### Out of Scope

- Breaking or removing existing per-component icon props (`closeIcon`, `expandIcon`, etc.).
- Requiring `react-native-svg` for React Native apps using the default `animated` engine.
- Redesigning `@pureform/icons-{lucide,phosphor,iconify,material-symbols}` (they remain compatible via `PureformProvider.icons` and `useIconStyle()`).
- Build-time multi-color SVG lowering or opt-in inline-SVG web codegen mode (tracked as revisit conditions in `docs/decisions/centralized-icon-provision.md`).

---

## Assumptions & Open Questions

### Assumptions (to verify in Step 1)

1. **CSS `mask-image` data-URI encoding** works reliably across Chromium/WebKit/Gecko in Vitest Playwright browser component tests (including `mask-size: contain`, `mask-repeat: no-repeat`, `mask-position: center`, `background-color: currentColor`).
2. **`@pureform/panda-adapter` and `@pureform/tailwind-adapter`** reuse `@pureform/css-lowering` / `@pureform/css-adapter` stylesheet emission or can emit the exact same `--pf-icon-*` rules without duplicating lowering logic. _(Verify before Step 6.)_
3. **`packages/react-native/src/engine.ts`** can expose an optional `renderSvgIcon` (or `Svg` / `Path` primitives) on SVG engines (`animatedSvg`, `reanimatedSvg`) without pulling `react-native-svg` into the base `@pureform/react-native` entry point. _(Verify in Step 1.)_

### Open Questions

- None blocking Step 1. All costly architectural choices are settled in [`docs/decisions/centralized-icon-provision.md`](../decisions/centralized-icon-provision.md).

---

## Impact

| Area                                        | Packages / Files                                                                                                                                                                                                                |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Core AST, schema, validation, typed helpers | `packages/core/src/{ast/nodes.ts,ast/helpers/,types.ts,define.ts,path.ts,typed.ts}`                                                                                                                                             |
| Preset specs & icons                        | `packages/preset/src/{icons.ts,pureform.ts,components/*.ts}`                                                                                                                                                                    |
| Anatomy                                     | `packages/anatomy/src/{types.ts,derive.ts,composites.ts,generated.ts}` (generated via `omni run -p @pureform/anatomy generate`)                                                                                                 |
| Styling & registry types                    | `packages/styling/src/{registry.ts,types.ts}`, `packages/styling-web/src/registry.ts`                                                                                                                                           |
| Web lowering & adapters                     | `packages/css-lowering/src/`, `packages/css-adapter/src/`, `packages/panda-adapter/src/`, `packages/tailwind-adapter/src/`                                                                                                      |
| RN adapter                                  | `packages/rn-adapter/src/{codegen.ts,factory.ts,svg.tsx}`                                                                                                                                                                       |
| Codegen & pruning                           | `packages/generate/src/{adapter.ts,generate.ts,registry-index.ts,shape.ts,tokens.ts,usage.ts}`                                                                                                                                  |
| Shared bindings                             | `packages/binding-core/src/{provider.ts,glyphs.ts,icons.ts}`, `packages/binding-web/src/`                                                                                                                                       |
| Framework bindings                          | `packages/react/src/{provider.tsx,icons.tsx,glyphs.tsx,<27 components>}`, `packages/solid/src/{provider.tsx,icons.tsx,glyphs.tsx,<28 components>}`, `packages/react-native/src/{provider.tsx,engine.ts,icons.tsx,<components>}` |
| Docs                                        | `docs/patterns/{styling-and-specs.md,cli-and-codegen.md,bindings-and-machines.md}`, `docs/tooling.md`, package `README.md`s                                                                                                     |

---

## Approach

See [`docs/decisions/centralized-icon-provision.md`](../decisions/centralized-icon-provision.md) for full rationale and rejected options.

Summary of the chosen approach:

1. Build-time portable `IconNode` + dedicated `IconRefNode` (`pf.icon(name)`), declared on `CoreConfig.icons`, `BaseComponentSpec.icons`, and `ThemeOverride.icons`.
2. Target-native codegen: CSS `--pf-icon-*` + `mask-image` on web; flat pre-resolved RN tables on native.
3. Runtime `<PureformProvider icons={...}>` in a dedicated `IconContext` accepting any framework-native icon, layered above theme/base build-time icons and below instance props.
4. Deliver **Step 1 as a thin end-to-end prototype slice** (`snackbar` + `toast`) across `core` → `css-adapter` / `rn-adapter` / `generate` → `react`, `solid`, and `react-native` to prove the riskiest assumptions before migrating all ~27–28 components.

---

## Steps

### Step 1 — Thin End-to-End Prototype Slice (`snackbar` + `toast`) _(Riskiest Part First)_

- **Depends on:** None (starts now).
- **Goal:** Prove the full contract and target-native lowering end to end on two representative components (`snackbar`: 1 icon; `toast`: 6 icons sharing 2 slots) across `css` + `native` targets and React, Solid, and React Native.
- **Changes:**
    - `@pureform/core`: Add `IconNode`, `IconRefNode`, `IconDeclaration`, `ComponentIconEntry`, `icon()`, `iconRef()`, `CoreConfig.icons`, `BaseComponentSpec.icons`, `ThemeOverride.icons`, `pf.icon()`, `validateConfig()`, and atomic `mergeConfigs()`.
    - `@pureform/preset` & `@pureform/anatomy`: Add `materialIcons` (initial subset for `snackbar` + `toast`) and `icons` on `snackbar` and `toast`; extend `deriveAnatomy` and regenerate `packages/anatomy/src/generated.ts`.
    - `@pureform/styling`, `@pureform/css-lowering`, `@pureform/css-adapter`, `@pureform/rn-adapter`, `@pureform/generate`:
        - Emit CSS `--pf-icon-*` + `mask-image` (base + `[<themeAttribute>="<name>"]` + `[data-pf-filled]`) in `css-adapter`.
        - Emit pre-resolved flat RN icon tables in `rn-adapter` and wire `engine.svg` vs. `Glyph` fallback (rendering `null` + dev `warnOnce` when `fallback` is absent).
        - Emit `IconRegistry` and `ComponentRegistry[name].icons` in `registry.d.ts`.
    - `@pureform/binding-core`, `@pureform/react`, `@pureform/solid`, `@pureform/react-native`:
        - Add `IconContext`, `PureformProvider.icons`, and `useIcon()`.
        - Wire `Snackbar` and `Toast` in React, Solid, and React Native.
- **Verification:**
    - `omni -i run -p @pureform/anatomy generate`
    - `omni -i run test:unit -p @pureform/core -p @pureform/preset -p @pureform/anatomy -p @pureform/css-lowering -p @pureform/css-adapter -p @pureform/rn-adapter -p @pureform/generate -p @pureform/binding-core`
    - `omni -i run test:component -p @pureform/react -p @pureform/solid -p @pureform/react-native` (focused on provider, snackbar, toast, SSR/hydration, and zero-rerender theme switch tests)
    - Independent review of contracts and prototype before proceeding to Step 2.
- **Undo:** Purely additive; revert the branch/commit to restore prior state cleanly.

### Step 2 — Full Preset Icon Catalog, Composites & Pruning

- **Depends on:** Step 1 (contracts verified).
- **Goal:** Declare icons on all remaining preset component specs (~26 components) and composites (`copyButton`, etc.), and implement icon pruning in `@pureform/generate`.
- **Changes:**
    - Complete `materialIcons` in `@pureform/preset` (migrating all paths from `GLYPH_PATHS` / `TOAST_GLYPH_PATHS` + RN text fallbacks).
    - Add `icons` declarations to all preset specs that render default icons (with `slot` and `mirror` where applicable).
    - Add composite `icons` declarations in `packages/anatomy/src/composites.ts`; regenerate `packages/anatomy/src/generated.ts`.
    - Extend `packages/generate/src/tokens.ts` / `usage.ts` to prune unreachable icons and excluded theme icon overrides during `narrowConfig`.
- **Verification:**
    - `omni -i run -p @pureform/anatomy generate`
    - `omni -i run test:unit -p @pureform/preset -p @pureform/anatomy -p @pureform/generate`
- **Undo:** Revert Step 2 commit(s); Step 1 remains working.

### Step 3 — Web Adapter Parity (`@pureform/panda-adapter` & `@pureform/tailwind-adapter`)

- **Depends on:** Step 1 (can run in parallel with Steps 2, 4, 5 once Step 1 contracts freeze).
- **Goal:** Ensure `panda` and `tailwind` targets emit the same CSS-native `--pf-icon-*` + `mask-image` rules as `css-adapter`.
- **Changes:**
    - Wire shared `@pureform/css-lowering` icon CSS emission into `packages/panda-adapter/` and `packages/tailwind-adapter/`.
    - Add unit tests verifying identical icon CSS output (base, configured `themeAttribute` including default `data-theme` and custom `themeAttribute: "data-pf-theme"`, and `filledPath`) across `css`, `panda`, and `tailwind`.
- **Verification:**
    - `omni -i run test:unit -p @pureform/panda-adapter -p @pureform/tailwind-adapter`
- **Undo:** Revert Step 3 commit(s).

### Step 4 — Migrate Remaining Web Framework Bindings (React & Solid)

- **Depends on:** Step 2 (can be split into two independent briefs: **4a React** and **4b Solid**).
- **Goal:** Switch the remaining ~25 React components and ~26 Solid components from hard-coded `glyphs.tsx` imports to `useIcon()`, keeping `glyphs.tsx` as registry-less fallback only.
- **Changes:**
    - **4a (`@pureform/react`):** Replace direct `glyphs.tsx` usage in all components with `useIcon(component, role)` / `useIcon(semanticKey)`, preserving instance prop precedence and RTL mirroring. Add tests for provider overrides and SSR.
    - **4b (`@pureform/solid`):** Same migration for `@pureform/solid`.
- **Verification:**
    - `omni -i run test:component -p @pureform/react` (for 4a)
    - `omni -i run test:component -p @pureform/solid` (for 4b)
- **Undo:** Revert 4a / 4b independently; each component falls back to existing glyphs.

### Step 5 — Migrate Remaining React Native Bindings

- **Depends on:** Step 2 (independent of Step 3 and Step 4).
- **Goal:** Switch all remaining React Native components with default glyphs to `useIcon()` backed by pre-resolved `.pureform/rn/` icon tables (`engine.svg` vector rendering + `Glyph` fallback) and `PureformProvider.icons`.
- **Changes:**
    - Update RN components (`snackbar`, `checkbox`, `rating`, `color-picker`, `side-sheet`, `fullscreen-dialog`, `fab-menu`, `copy-button`, `table`, etc.) to resolve default icons via `useIcon()`.
    - Add component tests covering `animated` (`Glyph` fallback), `animatedSvg` (SVG path rendering), `ThemeOverride.icons`, nested `PureformProvider.icons`, and instance prop precedence.
- **Verification:**
    - `omni -i run test:component -p @pureform/react-native`
- **Undo:** Revert Step 5 commit(s).

### Step 6 — Integration, Docs & Cleanup

- **Depends on:** Steps 2, 3, 4, 5.
- **Goal:** Integrate all slices, verify the full worked example across all targets, update repository documentation, and remove this temporary plan.
- **Changes:**
    - Run full workspace generation, type-checking, linting, formatting, build, and relevant test suites locally once.
    - Update `docs/patterns/styling-and-specs.md`, `docs/patterns/cli-and-codegen.md`, `docs/patterns/bindings-and-machines.md`, `docs/tooling.md`, and affected package `README.md`s.
    - Delete `docs/plans/centralized-icon-provision.md` once merged/complete.
- **Verification:**
    - `omni -i run -f=failed generate prepare`
    - `omni -i run check`
    - `omni -i run build`
    - `omni -i run test:unit` + targeted `test:component` across `@pureform/react`, `@pureform/solid`, `@pureform/react-native`, and `tests/component-suites`
    - Independent High-risk review of the integrated diff.
- **Undo:** Feature is optional and additive; any regression in a specific component can be reverted independently without unwinding the contract.

---

## Risks & Mitigations

| Risk                                                                                                             | Likelihood / Impact | Mitigation                                                                                                                                                                                         |
| ---------------------------------------------------------------------------------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **CSS `mask-image` data-URI edge cases** (escaping `#`/`%`, `filledPath` state toggling, RTL `mirror` transform) | Medium / High       | **Tested first in Step 1** with real browser tests in Playwright Chromium (`test:component`).                                                                                                      |
| **Theme switch causing unwanted re-renders on web**                                                              | Low / High          | Web build-time & themed icons resolve purely in CSS; `IconContext` only holds runtime `PureformProvider.icons`. Verified with a render-count test in Step 1.                                       |
| **Pulling `react-native-svg` into non-SVG RN bundles**                                                           | Medium / High       | SVG icon rendering attaches only to `engine.svg` engines (`@pureform/react-native/svg`, `/reanimated-svg`), matching existing `DrawingProps` isolation. Verified by unit/boundary tests in Step 1. |
| **Drift between `packages/preset` icons and `packages/anatomy/src/generated.ts`**                                | Low / Medium        | Existing anatomy drift test extended to cover `ComponentAnatomy.icons`; always regenerate via `omni -i run -p @pureform/anatomy generate`.                                                         |
| **Registry-less unit tests breaking**                                                                            | Medium / Medium     | `useIcon()` falls back to built-in default glyphs when no registry or icon entry is present.                                                                                                       |

---

## Delegation Briefs (for Parallel Slices After Step 1)

Work stays **solo** through Step 1 (contracts + prototype). After Step 1 is verified and contracts are frozen, Steps 3, 4a, 4b, and 5 are independent and may be delegated with these briefs:

- **Step 3 (`panda-adapter` + `tailwind-adapter`):** Goal: emit `--pf-icon-*` CSS rules via `@pureform/css-lowering`. Scope: `packages/panda-adapter/`, `packages/tailwind-adapter/`. Must not touch: `core`, `generate`, or framework packages. Checks: `omni -i run test:unit -p @pureform/panda-adapter -p @pureform/tailwind-adapter` + `check:types`.
- **Step 4a (`@pureform/react`):** Goal: migrate remaining ~25 components from `glyphs.tsx` to `useIcon()`. Scope: `packages/react/src/`. Must not touch: `solid`, `react-native`, `core`, `preset`. Checks: `omni -i run test:component -p @pureform/react` + `check:types`.
- **Step 4b (`@pureform/solid`):** Goal: migrate remaining ~26 components from `glyphs.tsx` to `useIcon()`. Scope: `packages/solid/src/`. Must not touch: `react`, `react-native`, `core`, `preset`. Checks: `omni -i run test:component -p @pureform/solid` + `check:types`.
- **Step 5 (`@pureform/react-native`):** Goal: migrate remaining RN components to `useIcon()`. Scope: `packages/react-native/src/`. Must not touch: web adapters or web bindings. Checks: `omni -i run test:component -p @pureform/react-native` + `check:types`.

One integrating agent merges all parts and runs Step 6's broad verification locally.

---

## Ready-to-Build Check

- [x] Another engineer/agent could start Step 1 without asking clarifying questions.
- [x] Goal, scope, and executable worked example are stated.
- [x] No open questions block Step 1.
- [x] Riskiest part (CSS `mask-image` lowering + RN `engine.svg`/fallback + `IconContext` on `snackbar`/`toast`) is Step 1.
- [x] Every step has an explicit verification command and undo path.
- [x] Costly-to-reverse decisions are recorded in `docs/decisions/centralized-icon-provision.md`.

---

## Status

| Step                                             | Status  | Notes                                          |
| ------------------------------------------------ | ------- | ---------------------------------------------- |
| Decision record                                  | Done    | `docs/decisions/centralized-icon-provision.md` |
| Step 1 — Thin E2E slice (`snackbar`, `toast`)    | Pending | Awaiting plan approval (High risk)             |
| Step 2 — Full preset icons, composites & pruning | Pending | Blocked by Step 1                              |
| Step 3 — Panda & Tailwind adapter parity         | Pending | Blocked by Step 1                              |
| Step 4 — React & Solid component migration       | Pending | Blocked by Step 2                              |
| Step 5 — React Native component migration        | Pending | Blocked by Step 2                              |
| Step 6 — Integration, docs & cleanup             | Pending | Blocked by Steps 2–5                           |
