# Official icon integration packages (`@pureform/icons-*`): design doc

Status: implementing (Wave 1).

## 1. Problem

Pureform's core bindings (`@pureform/react`, `@pureform/solid`, `@pureform/react-native`) ship no
icon set by design (`docs/design/component-architecture.md` §9.6). Every icon slot (`Button.Icon`,
`TextField.LeadingIcon`, `NavigationBar.Icon`, standalone `<Icon>`, and ready-made `icon` /
`leadingIcon` / `trailingIcon` props) already owns:

- **Size:** `width`, `height`, and `font-size` on web; `style.fontSize` / `style.width` on React
  Native.
- **Color:** `color` on web; `style.color` on React Native.
- **Fill state:** `font-variation-settings: "FILL" <0|1>` on web; `Selected.iconFills` on React
  Native (driven by active navigation destinations, selected toggle icon buttons, and `<Icon
  filled />`).
- **Direction & accessibility:** `mirror` (RTL `scaleX(-1)`) and `aria-hidden` / `role="img"` live
  on the slot.

In practice, popular icon libraries still need boilerplate to follow that contract:

- React/Solid SVG icon libraries default to `size={24}` instead of `1em`.
- Multi-weight sets (Phosphor) need `useIconStyle().filled` mapped to `weight="fill"`.
- Name-based sets (Iconify) need `filledIcon` swapped when `useIconStyle().filled` changes.
- React Native has no CSS inheritance, so every icon must read `{ size, color, filled }` from
  `useIconStyle()`.

## 2. Package layout

One independent npm package per icon ecosystem under `packages/icons-*`, each exporting three
self-contained subpaths:

- `@pureform/icons-<lib>/react`
- `@pureform/icons-<lib>/solid`
- `@pureform/icons-<lib>/react-native`

### Wave 1 packages

| Package | Directory | Ecosystem |
| --- | --- | --- |
| `@pureform/icons-material-symbols` | `packages/icons-material-symbols` | Material Symbols variable font (web) & font glyphs (RN) |
| `@pureform/icons-lucide` | `packages/icons-lucide` | Lucide (`lucide-react`, `lucide-react-native`, `lucide` `IconNode`, Solid components) |
| `@pureform/icons-phosphor` | `packages/icons-phosphor` | Phosphor (`@phosphor-icons/react`, `phosphor-react-native`, Solid components) |
| `@pureform/icons-iconify` | `packages/icons-iconify` | Iconify (`@iconify-json/*` icon data + `@iconify/react` / custom string renderer + `react-native-svg` `SvgXml`) |

### Dependency isolation

- `dependencies` is empty (no runtime dependencies pulled by default).
- All framework packages (`@pureform/react`, `@pureform/solid`, `@pureform/react-native`, `react`,
  `solid-js`, `react-native`) and optional upstream packages (`react-native-svg`, `@iconify/react`)
  are declared in `peerDependencies` with `peerDependenciesMeta.*.optional: true`.
- A consumer using only one framework never installs or bundles the other frameworks' dependencies.
- `"sideEffects": false` on every package.
- Each subpath's `.d.ts` is self-contained and never re-exports from sibling subpaths.

### Build mechanics

Each package builds in a single `vite build` pass (matching `packages/release/src/build-packages.ts`):

- `src/react.ts` and `src/react-native.ts` use `createElement` from `react` (plain `.ts`, emitting
  `dist/react.js` and `dist/react-native.js` + `.d.ts`).
- `src/solid.tsx` uses Solid JSX preserved as `dist/solid.jsx` + `dist/solid.d.ts` (`oxc: false`,
  `transform: { jsx: "preserve" }`, `minify: false`), matching `@pureform/solid` so the consuming
  app's `@solidjs/vite-plugin` compiles it for DOM or SSR.
- `tsconfig.json` uses `"jsx": "preserve"` and `"jsxImportSource": "solid-js"`.

## 3. API conventions

Every package ships **both**:

1. **A wrapper component** for inline use: `<LucideIcon icon={Search} />`,
   `<PhosphorIcon icon={Heart} />`, `<MaterialSymbol name="home" />`,
   `<IconifyIcon icon={homeOutline} filledIcon={home} />`.
2. **An adapter factory** (`adapt*`) for pre-binding reusable app icons once:
   `export const HomeIcon = adaptPhosphor(House);`.

Explicit props passed by the caller (`size`, `color`, `weight`, `filled`, etc.) always take
precedence over slot defaults.

### Fill-state policy

Auto-filling is enabled **only** for icon sets with authored filled forms:

| Package | Default when slot `filled === true` | Override / opt-in |
| --- | --- | --- |
| `@pureform/icons-material-symbols` | **Auto-fill** (inherits CSS `"FILL"` axis on web; uses `filledFontFamilies` on RN) | `filled={true \| false}` |
| `@pureform/icons-phosphor` | **Auto-fill** (`weight="fill"`) | `weight`, `defaultWeight`, `filledWeight` |
| `@pureform/icons-lucide` | **Stay outlined** (`filledBehavior="none"`) | `filledIcon`, `filledBehavior="fill" \| "bold"` |
| `@pureform/icons-iconify` | **Stay on `icon`** | `filledIcon` (auto-swaps when provided) |

Stroke-only sets like Lucide stay outlined by default because setting `fill="currentColor"` on open
stroke paths (`Search`, `Home`, `Settings`, `Mail`, `Bell`) produces broken solid blobs; apps opt
in per closed-silhouette icon (`Heart`, `Star`, `Bookmark`) via `filledBehavior="fill"`, bump
stroke weight via `filledBehavior="bold"`, or swap via `filledIcon`.

## 4. Per-package design

### 4.1 `@pureform/icons-material-symbols`

- **Exports (per subpath):** `MaterialSymbol`, `adaptMaterialSymbol`, and `MaterialSymbolProps`
  (plus `MaterialSymbolVariant`: `"outlined" | "rounded" | "sharp"`).
- **Web (`./react`, `./solid`):**
  - Renders `<span class="material-symbols-<variant>">` (merging user `class`/`className`) with
    inline defaults `fontSize: "1em"`, `lineHeight: 1`, `color: "currentColor"`,
    `display: "inline-flex"`, `alignItems: "center"`, `justifyContent: "center"`,
    `userSelect: "none"`.
  - **Zero observer overhead by default:** does not call `useIconStyle()` on web — the slot's
    `font-variation-settings: "FILL" <0|1>` cascades directly through CSS.
  - When explicit axis props (`filled`, `weight`, `grade`, `opticalSize`) are passed, writes
    `fontVariationSettings` combining only the provided axes.
- **React Native (`./react-native`):**
  - Reads `{ size, color, filled }` from `useIconStyle()`.
  - Exports `MaterialSymbolProvider` + `useMaterialSymbolConfig` so apps register their bundled font
    families (`fontFamilies: { outlined, rounded, sharp }`, optional `filledFontFamilies`, and
    optional `glyphMap` for codepoint-based fonts) once at the app root.
  - Renders `<Text selectable={false}>` with `fontFamily`, `fontSize: size ?? style.size ?? 24`,
    `lineHeight: size ?? style.size ?? 24`, and `color: color ?? style.color`.

### 4.2 `@pureform/icons-lucide`

- **Exports (per subpath):** `LucideIcon`, `adaptLucide`, `LucideIconProps`, `LucideIconComponent`,
  `LucideIconNode`, `LucideFilledBehavior`.
- **Web (`./react`, `./solid`):**
  - Accepts either a component `(props) => Node` (e.g. from `lucide-react` or a Solid component) OR
    Lucide's framework-agnostic `IconNode` tuple array (`readonly [tag, attrs][]` from `lucide`),
    rendering a native `<svg viewBox="0 0 24 24" width="1em" height="1em">` directly. Supporting
    `IconNode` guarantees first-class Solid 2 compatibility regardless of upstream `lucide-solid`
    releases.
  - Defaults `size` to `"1em"` and `color` to `"currentColor"`.
  - Reads `useIconStyle().filled` to handle `filledIcon` and `filledBehavior` (`"none"` | `"fill"`
    | `"bold"`).
- **React Native (`./react-native`):**
  - Accepts any `lucide-react-native` component.
  - Reads `{ size, color, filled }` from `useIconStyle()`, defaulting `size` to `style.size ?? 24`
    and `color` to `style.color`.
  - Applies `filledIcon` and `filledBehavior` (`"none"` | `"fill"` | `"bold"`).

### 4.3 `@pureform/icons-phosphor`

- **Exports (per subpath):** `PhosphorIcon`, `adaptPhosphor`, `PhosphorIconProps`,
  `PhosphorIconComponent`, `PhosphorWeight`.
- **Structural component typing:** accepts any component matching `{ size?, color?, weight?,
  mirrored? }`, so it works seamlessly with `@phosphor-icons/react`, `phosphor-react`,
  `phosphor-react-native`, and Solid Phosphor bindings without locking to one package name.
- **Fill mapping:** `weight ?? (style.filled ? filledWeight : defaultWeight)` where
  `defaultWeight = "regular"` and `filledWeight = "fill"`.
- **Web (`./react`, `./solid`):** defaults `size` to `"1em"` and `color` to `"currentColor"`.
- **React Native (`./react-native`):** defaults `size` to `style.size ?? 24` and `color` to
  `style.color`.

### 4.4 `@pureform/icons-iconify`

- **Exports (per subpath):** `IconifyIcon`, `adaptIconify`, `IconifyIconProps`, `IconifyIconData`,
  `IconifyRenderer`, `buildIconifySvg`.
- **Shared core (`src/svg.ts`):** pure helper that builds `<svg>` markup and attributes
  (`viewBox`, `width`, `height`, `body`, `hFlip`/`vFlip`/`rotate` transforms, and per-instance SVG
  ID namespacing) from `IconifyIconData` (`{ body, width?, height?, left?, top?, hFlip?, vFlip?,
  rotate? }`, compatible with `@iconify/types` and `@iconify-json/*`). `data.body` must be trusted
  SVG markup (such as pre-authored `@iconify-json/*` data): escaping `<svg>` attributes does not
  sanitize `data.body`.
- **Web (`./react`, `./solid`):**
  - When `icon` is an `IconifyIconData` object: renders an inline `<svg width="1em" height="1em"
    viewBox="...">` directly with zero runtime dependencies.
  - When `icon` is a string (e.g. `"mdi:home"`): delegates to a provided `renderer` prop (or
    `IconifyProvider` context, e.g. `@iconify/react`'s `Icon` component).
  - Swaps to `filledIcon` automatically when `useIconStyle().filled` is `true`.
- **React Native (`./react-native`):**
  - When `icon` is an `IconifyIconData` object: builds the SVG markup with `buildIconifySvg` and
    renders via `react-native-svg`'s `SvgXml` using `width={size}`, `height={size}`,
    `color={color}` from `useIconStyle()`.
  - Also supports a custom `renderer` / `IconifyProvider` for apps using a different RN Iconify
    loader.

## 5. Release & workspace integration

- Each package is registered as an independent npm release group in `hatsu.config.ts`
  (`@anchor:new-independent-npm-package` and `@anchor:new-binding-package`) with
  `dependsOn: ["core"]` and version `0.1.0-rc.1`.
- Each package includes `project.omni.yaml` (standard `build`, `check`, `test:unit` targets) and
  unit tests covering all three subpaths (`react`, `solid`, `react-native`) plus slot fill-state
  transitions, explicit prop overrides, and `adapt*` factories.
