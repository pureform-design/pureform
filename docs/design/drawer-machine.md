# Design: `@pureform/machines/drawer` (Option A + M3 Extensions)

## Problem & Constraints

Pureform's `BottomSheet` and `SideSheet` currently reuse `@pureform/machines/dialog` for open/close/modal/focus state, while gesture physics live outside the FSM in platform-specific helpers (`packages/binding-core/src/components/sheet.ts`, `packages/binding-web/src/sheet-drag.ts`, `packages/binding-web/src/side-sheet-drag.ts`, and `packages/react-native/src/bottom-sheet/bottom-sheet.tsx`).

This leaves two gaps:
1. **No standalone `drawer` machine** in `@pureform/machines` with Zag parity (`snapPoints`, `swipeArea`, `swipeDirection`, `DrawerStack`, `dragging`, `getOpenPercentage()`, `triggerValue`).
2. **Duplicated gesture state logic** across web (`sheet-drag.ts`, `side-sheet-drag.ts`) and React Native (`PanResponder` state machines).

**Constraints:**
- `@pureform/machines/drawer` must remain **zero-DOM and platform-agnostic** (built on `@pureform/fsm-core`).
- Must preserve all existing Pureform Material 3 / Compose behaviors:
  - Async `onClose` confirmation (`CloseAsker` holding the sheet mid-drag until a Promise resolves/rejects).
  - **Coplanar** `SideSheet` layout margin synchronization (`margin-inline-start`/`margin-inline-end` tracking drag offset).
  - **60fps native-driver gestures** on React Native (`Animated.Value` + velocity-carrying `Animated.spring`) and **zero-rerender drag** on Web (direct CSS variable `--drawer-translate` mutation during pointer move).
- Must stay backwards-compatible with `BottomSheet` (`partiallyExpandable`, `expanded`, `defaultExpanded`, `onExpandedChange`, `contentDraggable`, `onClose`) and `SideSheet` (`side`, `coplanar`, `onClose`).

---

## Proposed Design

### 1. FSM States & Lifecycle

```
closed ──(SWIPE_AREA.START)──► swipe-area-dragging ──(threshold met)──► swiping-open ──► open
  │                                    │                                                     ▲
  ├──(OPEN / TRIGGER.CLICK)────────────┴─────────────────────────────────────────────────────┘
  │
open ──(DRAG.START)──► dragging ──(DRAG.END → dismiss + onClose)──► confirming-close
  │                       │                                            │         │
  │                       ├──(DRAG.END → snap)──► open                 │(yes)    │(no → snap back)
  │                       └──(DRAG.END → dismiss, no onClose)──► closing         └──► open
  ├──(ESCAPE / OUTSIDE / CLOSE_TRIGGER)──► [confirming-close?] ──► closing ──► closed
```

- **`confirming-close`** is Pureform's M3 extension for async `onClose`: while in `confirming-close`, the machine preserves `dragOffset` (holding the sheet where the user released it) and ignores stale answers if a new `DRAG.START` interrupts it (matching `CloseAsker` semantics).
- **`closing`** runs the exit transition / presence unmount before settling in `closed`.

### 2. Snap Points & M3 Compatibility

- Supports Zag's full `SnapPoint = number | string` (`0..1` fraction of viewport/content or pixel/rem string like `"320px"`), plus `snapPoints`, `snapPoint`, `defaultSnapPoint`, `onSnapPointChange`, `snapToSequentialPoints`.
- Pureform's `BottomSheet` maps cleanly onto `drawer`:
  - `partiallyExpandable: true` → `snapPoints: [0.5, 1]`, `expanded: true` → `snapPoint: 1`, `expanded: false` → `snapPoint: 0.5`.
  - `partiallyExpandable: false` → `snapPoints: [1]`.
- Pureform's `SideSheet` maps cleanly onto `drawer`:
  - `side: "end"` → `swipeDirection: "end"`, `snapPoints: [1]`.
  - `side: "start"` → `swipeDirection: "start"`, `snapPoints: [1]`.

### 3. Gesture Bridge (Zero-Rerender Web & 60fps React Native)

To avoid per-frame framework re-renders during drag:
- **Discrete events go through the FSM:** `DRAG.START`, `DRAG.END` (carrying `{ offset, velocity }`), `SNAP_POINT.SET`, `SWIPE_AREA.START`, `SWIPE_AREA.END`, `SIZE.SET` (measured `contentSize` & `viewportSize`).
- **Continuous frame offsets bypass framework state:**
  - **Web (`connectDrawerWeb`):** Pointer drag writes `--drawer-translate` and `--drawer-swipe-progress` directly to `contentEl.style` (and mirrors `-offset` onto `positionerEl.style[marginProperty]` when `coplanar: true`). On `DRAG.END`, the FSM computes the target (`snapPoint` or `"closed"` / `"confirming-close"`) using `resolveSnapRelease({ offset, velocity, snapPoints, velocityThreshold, closeThreshold, snapToSequentialPoints })`, and the web connector runs `settleTransition` carrying the release velocity.
  - **React Native:** `PanResponder` drives `Animated.Value` directly at 60fps. On release, it dispatches `DRAG.END({ offset, velocity })` to the FSM; the FSM transitions to the target `snapPoint` or `closing`/`confirming-close`, and RN runs `Animated.spring` with the release velocity.
- `api.getOpenPercentage()` returns `0` when closed, and otherwise computes `0..1` from the visible extent (`(contentSize - offset) / contentSize`, clamped to `0..1`) based on the current active offset (or snap point offset when idle).

### 4. Nested `DrawerStack`

- Provide an optional `createDrawerStack()` store in `@pureform/machines/drawer` matching Zag's `DrawerStack` interface (`register`, `unregister`, `setOpen`, `setHeight`, `setSwipe`, `getSnapshot`, `subscribe`) and `connectDrawerStackWeb()` (`getIndentProps()`, `getIndentBackgroundProps()`).
- Opt-in via the `stack` prop on `DrawerProps`; zero overhead when omitted (default for M3 sheets).
- Tracks `nestedMetrics` (`count`, `height`, `frontmostHeight`, `open`, `status: "idle" | "covering" | "covered" | "settling"`, `swiping`, `swipeProgress`).

---

## Interfaces & Data Shapes

### `DrawerProps` (in `packages/machines/src/drawer/drawer.types.ts`)
- **Dialog / overlay parity:** `id`, `dir`, `ids`, `open`, `defaultOpen`, `onOpenChange`, `modal` (default `true`), `role` (`"dialog" | "alertdialog"`), `trapFocus`, `preventScroll`, `restoreFocus`, `initialFocusEl`, `finalFocusEl`, `closeOnEscape`, `closeOnInteractOutside`, `InteractOutsideHandlers`, `triggerValue`, `defaultTriggerValue`, `onTriggerValueChange`.
- **Drawer / swipe parity:** `snapPoints` (default `[1]`), `snapPoint`, `defaultSnapPoint`, `onSnapPointChange`, `snapToSequentialPoints` (default `false`), `swipeDirection` (`"up" | "down" | "start" | "end"`, default `"down"`), `swipeVelocityThreshold` (default `700` px/s), `closeThreshold` (default `0.25`), `preventDragOnScroll` (default `true`), `stack?: DrawerStack`.
- **Pureform M3 extension:** `onClose?: () => boolean | Promise<boolean>` (async close guard; holds `confirming-close` until settled).

### `DrawerApi` (core) + `DrawerWebApi` (web connector)
- **State:** `open`, `modal`, `dragging`, `confirmingClose`, `triggerValue`, `snapPoints`, `swipeDirection`, `snapPoint`.
- **Methods:** `setOpen(open)`, `setTriggerValue(value)`, `setSnapPoint(snapPoint)`, `getOpenPercentage()`, `getSnapPointIndex()`, `getContentSize()`.
- **Web connector parts:** `getTriggerProps({ value })`, `getBackdropProps()`, `getPositionerProps()`, `getContentProps({ draggable })`, `getTitleProps()`, `getDescriptionProps()`, `getGrabberProps()`, `getGrabberIndicatorProps()`, `getCloseTriggerProps()`, `getSwipeAreaProps({ disabled, swipeDirection })`.
- **Web connector option:** `coplanar?: boolean` (mirrors `--drawer-translate` to `margin-inline-start`/`margin-inline-end` on positioner during drag and settle).

---

## Worked Example

- **Happy path:** A modal `BottomSheet` with `snapPoints: [0.5, 1]` and `defaultSnapPoint: 0.5` opens to 50% height. User drags up past velocity threshold → FSM transitions `dragging → open` with `snapPoint: 1` and fires `onSnapPointChange({ snapPoint: 1 })`. User drags down slowly past `closeThreshold` → FSM transitions `dragging → closing → closed`.
- **Complexities:**
  - **Async `onClose`:** User drags a dirty-form sheet down to dismiss; `onClose` returns a pending Promise. FSM enters `confirming-close`, holding the sheet at its release offset. User starts dragging again before the Promise resolves → `DRAG.START` increments the ask token (invalidating the stale Promise) and resumes `dragging`. When the user releases again and `onClose` resolves `false`, FSM returns to `open` and springs back to the active `snapPoint`.
  - **Coplanar `SideSheet` (`side: "start"`, RTL):** User swipes right (outward in RTL). Web connector updates `content.style.translate` and `positioner.style.marginInlineStart` in lockstep; releasing below threshold springs both back together.
  - **Scroll handoff:** User scrolls down inside a scrollable sheet body (`preventDragOnScroll: true`) → native scroll runs; the drawer claims the gesture when `scrollTop === 0` and dragging downward, or when dragging upward while the sheet is partially open (`sheetCanDragSurface` parity).
- **Edge cases:**
  - Sheet content shorter than `0.5 * viewportHeight`: resolved snap point clamps to `0` offset so it opens directly at full content height without dead drag space.
  - `swipeArea` edge-swipe cancelled mid-gesture → returns cleanly to `closed` without firing `onOpenChange({ open: true })`.
  - Nested drawers sharing a `DrawerStack`: opening drawer B updates drawer A's `nestedMetrics.status` (`idle → covering → covered`) and reflects B's live `swipeProgress` while dragging.

---

## Alternatives Rejected

1. **Keep `dialog` + ad-hoc `sheet-drag.ts` / `side-sheet-drag.ts`:** Leaves `@pureform/machines` without a `drawer` export, keeps binary `partial`/`expanded` limitation, and duplicates gesture state machines across Web and RN.
2. **Pure Zag port without M3 extensions:** Drops `CloseAsker` async hold-on-drag, coplanar `SideSheet` margin sync, and RN 60fps native-driver gestures — regressing existing Pureform components.
3. **Store per-frame `dragOffset` in reactive framework state:** Causes 60Hz React/Solid re-renders during drag and drops frames on React Native.

---

## Failure Modes & Mitigations

- **Stale async `onClose` resolving after re-drag or unmount:** Guarded by a monotonic `askId` counter inside the FSM (same pattern as `closeAsker`), plus cleanup on `closed`/service stop.
- **Scroll vs. drag fighting on touch devices:** Respect `preventDragOnScroll` by checking ancestor scroll containers along the swipe axis before claiming pointer capture (matching existing `sheetCanDragSurface` + `touch-action: pan-y`).
- **Coplanar margin leaks if drag is cancelled or sheet unmounts mid-drag:** Restore saved inline margin property on `DRAG.CANCEL`, `closed`, and connector cleanup.

---

## Testing & Rollout

1. **Unit tests (`packages/machines/src/drawer/drawer.spec.ts`):** State transitions (`closed`, `swipe-area-dragging`, `swiping-open`, `open`, `dragging`, `confirming-close`, `closing`), snap-point resolution & sequential snapping, velocity/distance release math, stale `onClose` cancellation, `DrawerStack` nested metrics.
2. **Web connector tests (`packages/binding-web/src/connect/drawer.spec.ts`):** Pointer drag + `--drawer-translate`, coplanar margin sync in LTR/RTL, `swipeArea`, `InteractOutsideHandlers`, scroll-boundary handoff.
3. **Rollout:**
   - **Phase 1:** Ship `@pureform/machines/drawer` + `connectDrawerWeb` as a new additive machine (no existing component changes yet).
   - **Phase 2:** Migrate `BottomSheet` and `SideSheet` (`solid-web`, `react-web`, `react-native`) onto `drawer` behind existing component props; verify all existing `bottom-sheet.component.spec.tsx` and `side-sheet.component.spec.tsx` suites pass unchanged, and retain deprecated compatibility wrappers for exported `sheet-drag.ts` / `side-sheet-drag.ts` helpers until the next breaking release.

---

## Open Questions

1. **Threshold defaults for `BottomSheet` vs generic `drawer`:** Zag defaults to `swipeVelocityThreshold: 700` px/s and `closeThreshold: 0.25`, while Pureform's M3 `BottomSheet` uses Compose's `125` px/s + `56px` positional threshold for both closing and adjacent snap-point transitions. Proposal: keep Zag's defaults on generic `drawer`, and expose a `snapThreshold` (absolute px) prop alongside `closeThreshold` so `BottomSheet` passes its Compose thresholds for snap transitions and closing.
2. **Should `DrawerStack` land in Phase 1 or Phase 2?** Proposal: include the `DrawerStack` store in Phase 1 so the machine's `stack` contract is settled from day one, while M3 sheets leave `stack` unset by default.
