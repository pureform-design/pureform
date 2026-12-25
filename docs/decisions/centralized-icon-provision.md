# Centralized Optional Icon Provision

- **Status:** Accepted
- **Date:** 2026-12-25
- **Related plan:** `docs/plans/centralized-icon-provision.md` (temporary; removed when work finishes)

## Context

Pureform currently hard-codes ~22 default SVG glyph paths in `packages/binding-core/src/glyphs.ts` (`GLYPH_PATHS`, `TOAST_GLYPH_PATHS`), wrapped in framework-specific `<svg>` components in `packages/react/src/glyphs.tsx` and `packages/solid/src/glyphs.tsx`, and text characters in `packages/react-native/src/`. Roughly 27–28 components per framework import these directly.

Users can override individual icons per component instance (e.g. `<Snackbar closeIcon={...} />`), or use `@pureform/icons-{lucide,phosphor,iconify,material-symbols}` manually at each call site, but there is no centralized way to:

1. Declare what icons a component uses inside its component spec (`defineComponent` / `defineSlotComponent`).
2. Provide or override icons centrally at **build time** (in `CoreConfig` and `ThemeOverride`, parallel to tokens) with target-native, low-overhead codegen.
3. Provide or override icons centrally at **runtime** (via `<PureformProvider icons={...}>`) using any framework-native icon representation (Lucide, Phosphor, Material Symbols, Iconify, custom JSX, or portable icon data) across React, Solid, and React Native.

## Decisions

### 1. Dedicated `IconRefNode` (`pf.icon`) instead of `AliasNode` (`pf.alias`)

- **Options considered:**
    - _Option A:_ Add `"icons"` as a flat root on `AliasNode` / `pf.alias("icons", "close")`.
    - _Option B (chosen):_ Introduce a dedicated `IconRefNode` (`{ type: "iconRef", name: string }`), constructed via `iconRef(name)` and `pf.icon(name)`.
- **Reason:** `AliasNode` is part of `RefNode` / `ValueNode` (`packages/core/src/ast/nodes.ts`), so adding `"icons"` to `pf.alias` would make icon references type-assignable to `StyleMap` properties (`color`, `width`, etc.) and conflate icons with CSS-var token aliases in `css-lowering` and `packages/generate/src/tokens.ts`. A dedicated `IconRefNode` keeps style tokens and icon references type-disjoint.

### 2. Portable `IconNode` data at build time (including `ThemeOverride.icons`), unconstrained framework icons at runtime

- **Options considered:**
    - _Option A:_ Runtime-only icon provision on `PureformProvider` (no build-time `CoreConfig.icons` or `ThemeOverride.icons`).
    - _Option B:_ Build-time `CoreConfig.icons` without `ThemeOverride.icons`.
    - _Option C (chosen):_ Build-time `CoreConfig.icons`, `BaseComponentSpec.icons`, and `ThemeOverride.icons` accept only portable, serializable `IconNode` / `IconRefNode` data (`path`, optional `viewBox`, optional `filledPath`, optional text `fallback`), while runtime `<PureformProvider icons={...}>` accepts any framework-native icon (component, element/node, render function, or `ResolvedIcon`).
- **Reason:** `CoreConfig` is evaluated in Node via `jiti` and compiled to web and native targets; restricting build-time icons to portable data preserves framework-agnostic configs while allowing named themes (`ThemeOverride`) to swap icon sets (e.g. rounded vs. sharp) cleanly. At runtime, users are already writing framework-specific code and need first-class support for icon libraries (`lucide-react`, `lucide-solid`, `phosphor-react-native`, custom components) without wrapping them in SVG paths.

### 3. Target-native codegen for minimal runtime work

- **Options considered:**
    - _Option A:_ Emit a single generic JSON icon map into `.pureform/` and interpret it with a shared runtime `<svg>` / `<Svg>` renderer on every platform.
    - _Option B (chosen):_ Lower portable `IconNode`s into each platform's fastest native representation during `@pureform/generate` codegen:
        - **Web (`css`, `panda`, `tailwind`):** Emit CSS custom properties (`--pf-icon-*`) with pre-encoded `url("data:image/svg+xml,...")` `mask-image` rules, scoping `ThemeOverride.icons` overrides with the target's configured `themeAttribute` (`[<themeAttribute>="<name>"]`, defaulting to `data-theme`) to match existing theme rules. Build-time icons render as lightweight CSS-backed elements with zero JS icon payload, zero JS re-renders on theme switches, and zero `useIconStyle()` observer overhead (`currentColor`, `1em`, and `filledPath` resolve in CSS).
        - **React Native (`@pureform/rn-adapter`):** Transpile icons at build time into flat, pre-resolved `O(1)` lookup tables in `.pureform/rn/` (`viewBox`, `paths`, `filledPaths?`, `fallback`), with all `IconRefNode` aliases and `ThemeOverride.icons` already resolved. Runtime renders via `react-native-svg` when `engine.svg` is `true`, or `<Glyph glyph={fallback} />` when `engine.svg` is `false` (keeping `react-native-svg` optional). When `engine.svg` is `false` and an `IconNode` omits `fallback`, the RN icon renderer returns `null` (never passing `undefined` to `<Glyph />`) and emits a one-time dev warning (`warnOnce`) suggesting adding `fallback`, enabling an `engine.svg` engine, or supplying a runtime override via `PureformProvider.icons`.
- **Reason:** Minimizes client bundle size and runtime work on both platforms, and matches Pureform's existing split between CSS-var web lowering and precomputed RN tables.

### 4. Role-keyed `BaseComponentSpec.icons` with optional metadata, plus composite declarations

- **Options considered:**
    - _Option A:_ Key component icons by slot name.
    - _Option B (chosen):_ Key component icons by **icon role name** (e.g. `toast.icons.{info, success, warning, error, loading, close}`), where each entry accepts bare `IconValue` or `{ value, slot?, mirror? }` (metadata-wrappable with `meta(...)`), derived into `ComponentAnatomy.icons`. Composites without a preset spec (e.g. `copyButton`) can both read global semantic icons and declare `icons` in `packages/anatomy/src/composites.ts` for per-component overrides.
- **Reason:** Multiple components (`toast`, `dataTable`, `datePicker`) render several distinct icons inside one slot. Role keys handle 1-to-1 and many-to-1 slots uniformly while still allowing optional `slot` validation and RTL `mirror` inheritance.

### 5. Dedicated `IconContext` and explicit precedence hierarchy

- **Resolution precedence (highest to lowest):**
    1. Instance prop (e.g. `<Snackbar closeIcon={...} />`)
    2. Runtime `<PureformProvider icons={...}>` (innermost provider wins; `components[cmp][role]` > top-level semantic `[key]`)
    3. Active `ThemeOverride.icons` (web: via CSS `[<themeAttribute>="<name>"]`; RN: via pre-resolved theme icon table)
    4. Base `CoreConfig.icons` / `BaseComponentSpec.icons`
    5. Framework built-in fallback (when no registry or icon entry exists)
- **Context isolation:** Runtime icon overrides live in a dedicated `IconContext` separate from `ComponentContext` so theme/token switches never cause unnecessary component re-renders.

## Consequences

- **Positive:**
    - Single source of truth for component icon contracts, typed end-to-end via `registry.d.ts` (`IconRegistry` and `ComponentRegistry[name].icons`).
    - Zero JS overhead and zero re-renders on web for build-time and theme-overridden icons.
    - Full escape hatch at runtime for any framework icon library without breaking existing per-instance icon props.
    - Strictly optional and additive: existing configs and apps without `icons` keep working unchanged.
- **Tradeoffs / what becomes harder:**
    - Web CSS `mask-image: url("data:image/svg+xml,...")` relies on `data:` URIs, which strict Content Security Policies without `img-src data:` can block.
    - Multi-color (non-monochrome) icons cannot be represented as CSS `mask-image` at build time; users needing multi-color icons must supply them via runtime `<PureformProvider icons={...}>` or instance props.
    - `@pureform/generate` bumps `OUTPUT_FORMAT` when generated registry output changes, requiring apps to re-run `pureform generate`.

## Revisit Conditions

Revisit this decision if:

1. Enterprise web consumers require strict CSP (`img-src 'self'` with no `data:`) for build-time icons — in which case an opt-in inline-SVG web codegen mode can be added alongside CSS-native lowering without changing `CoreConfig` or `BaseComponentSpec`.
2. Build-time multi-color icons become a core requirement — in which case `IconNode` can be extended with a `mode: "mask" | "svg"` or `background-image` lowering.
3. React Native adopts a built-in vector primitive that removes the `engine.svg` vs. `Glyph` split.
