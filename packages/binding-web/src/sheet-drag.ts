// Dragging a bottom sheet anywhere on its surface (or by its drag handle): the sheet follows the
// pointer vertically (never up past fully open), and where it's let go, with how fast, picks where
// it goes (`sheetRelease`): back to where it rests, between partly and fully open on a sheet that
// can rest partly open, or away. Leaving, it goes from where the drag let go of it; settling, it
// starts at the drag's speed (`settleTransition`). On the drag handle, any primary pointer drags
// the sheet; elsewhere on the surface, touch drags that start mostly vertical move the
// sheet once any scrollable ancestor is at its top (or upward from partly open to expand), while
// native scrolling, horizontal gestures, sliders, and mouse/pen input work as ever. An app
// asked whether to close (`onClose`) may answer later: the sheet holds where it was let go until
// then. Whether the app kept it open is decided once the binding has rendered the close (it calls
// back), as on React Native, not a frame later. The press that ends a real drag doesn't also count
// as a click; on a sheet resting partly open, a press on the handle opens it fully, and on one
// fully open, puts it back partly open. A sheet resting partly open is placed again when it or the
// window changes size.

import type { CloseQuestion } from "@pureform/binding-core";
import {
    closeAsker,
    SHEET_HANDLE_SLOP,
    SHEET_SURFACE_SLOP,
    sheetCanDragSurface,
    sheetPartialOffset,
    sheetRelease,
} from "@pureform/binding-core";
import type { CloseAsker, SheetRest } from "@pureform/binding-core";
import { createDragVelocity } from "@pureform/binding-core";

import { swallowNextClick } from "./drag-click";
import { settleTransition } from "./settle";

export {
    SHEET_POSITIONAL_THRESHOLD,
    SHEET_VELOCITY_THRESHOLD,
} from "@pureform/binding-core";

// Moves shorter than these are a press, not a drag.
const HANDLE_SLOP = SHEET_HANDLE_SLOP;
const SURFACE_SLOP = SHEET_SURFACE_SLOP;

const hasScrolledAncestor = (
    target: EventTarget | null,
    boundary: HTMLElement,
): boolean => {
    let node: Element | null =
        target instanceof Element
            ? target
            : target instanceof Node
              ? target.parentElement
              : null;
    while (node && node !== boundary) {
        if (node.scrollTop > 0) {
            const overflowY = getComputedStyle(node).overflowY;
            if (
                overflowY === "auto" ||
                overflowY === "scroll" ||
                overflowY === "overlay"
            )
                return true;
        }
        node = node.parentElement;
    }
    return false;
};

const isSliderTarget = (
    target: EventTarget | null,
    boundary: HTMLElement,
): boolean => {
    let node: Element | null =
        target instanceof Element
            ? target
            : target instanceof Node
              ? target.parentElement
              : null;
    while (node && node !== boundary) {
        if (
            (node instanceof HTMLInputElement && node.type === "range") ||
            node.getAttribute("role") === "slider" ||
            node.getAttribute("data-scope") === "slider"
        )
            return true;
        node = node.parentElement;
    }
    return false;
};

const isNestedOverlayTarget = (
    target: EventTarget | null,
    boundary: HTMLElement,
): boolean => {
    let node: Element | null =
        target instanceof Element
            ? target
            : target instanceof Node
              ? target.parentElement
              : null;
    while (node && node !== boundary) {
        const part = node.getAttribute("data-part");
        const scope = node.getAttribute("data-scope");
        if (
            node.getAttribute("role") === "dialog" ||
            (part === "content" &&
                (scope === "bottom-sheet" || scope === "side-sheet"))
        )
            return true;
        node = node.parentElement;
    }
    return false;
};

/** What `dragToDismiss` takes besides the element, the sheet, and what closes it. */
export interface SheetDragOptions {
    /** Whether the sheet can rest partly open, read at each open and each release. */
    readonly partial?: (() => boolean) | undefined;
    /** Where a sheet that can rest partly open rests as it opens (`sheetOpeningRest`), read at
     *  each open. @default "partial" */
    readonly opening?: (() => SheetRest) | undefined;
    /** Called when where it rests changes (partly or fully open), and each time it opens, with
     *  whether it can move between the two (it's tall enough to rest partly open), and whether
     *  the user moved it (a drag let go, or a press on the handle), not an opening, a resize or
     *  a controlled `expanded`: only those report `onExpandedChange`. */
    readonly onRest?:
        | ((rest: SheetRest, movable: boolean, byUser: boolean) => void)
        | undefined;
    /** The var of the spring the sheet settles on (`springRoleVar(registry, "spatialDefault")`),
     *  so a settle samples it exactly rather than fitting one to its curve. */
    readonly spring?: string | undefined;
    /** The drag handle inside the sheet surface, when `dragToDismiss` is attached to the surface
     *  itself. Pointers starting inside the handle also accept mouse drags and use the tighter
     *  handle slop. */
    readonly handle?: (() => HTMLElement | null | undefined) | undefined;
    /** Whether touch drags on the sheet's content (outside `handle`) move the sheet.
     *  @default true */
    readonly surface?: (() => boolean) | undefined;
}

/** What stops `dragToDismiss`, moves the sheet to rest partly or fully open as a controlled
 *  `expanded` asks, and toggles between partly and fully open on a drag-handle press. */
export interface SheetDrag {
    (): void;
    readonly rest: (rest: SheetRest) => void;
    /** Toggles between partly and fully open when the sheet can rest partly open; returns
     *  whether it moved (false when the sheet isn't movable, so a handle press should close it). */
    readonly toggle: () => boolean;
}

/** Lets `element` (the sheet's surface, or its drag handle) drag `sheet`, calling `dismiss` when
 *  a drag should close it. When attached to the surface itself (`element === sheet()`), touch
 *  vertical drags anywhere on the surface move the sheet once scrollable descendants are at
 *  their top (or upward from partly open to expand), while pointers starting on `options.handle`
 *  also accept mouse and pen drags. `dismiss` closes the sheet and, once the binding has rendered that,
 *  calls `kept` if the sheet is still open (the app kept it), which settles it back. Given
 *  `onClose`, it asks first, through `asker` (the overlay's, so a later question from another way
 *  of closing makes this one moot): the sheet holds where it was let go until the answer, then
 *  leaves on `true` and settles back on `false` (or a rejection). Given `options.partial`, a sheet
 *  taller than half the viewport opens partly, and rests partly or fully open. Returns what stops
 *  it. */
export const dragToDismiss = (
    element: HTMLElement,
    sheet: () => HTMLElement | null | undefined,
    dismiss: (kept: () => void) => void,
    onClose?: CloseQuestion,
    asker: CloseAsker = closeAsker(),
    options: SheetDragOptions = {},
): SheetDrag => {
    let start:
        | {
              x: number;
              y: number;
              id: number;
              from: number;
              onHandle: boolean;
              target: EventTarget | null;
              down: PointerEvent;
              dragging?: boolean;
          }
        | undefined;
    // The pointer's recent positions, for the release's speed.
    const speed = createDragVelocity();
    let offset = 0;
    let rest: SheetRest = "expanded";
    // A drag ends with a click on the element; it was a drag, not a press.
    let swallow: (() => void) | undefined;
    let swallowTimer: ReturnType<typeof setTimeout> | undefined;
    const clearSwallow = () => {
        if (swallowTimer !== undefined) {
            clearTimeout(swallowTimer);
            swallowTimer = undefined;
        }
        swallow?.();
        swallow = undefined;
    };
    let stopSettle: (() => void) | undefined;

    let movable = false;
    const setRest = (next: SheetRest, opening = false, byUser = false) => {
        const surface = sheet();
        const canMove = surface ? partialOffset(surface) !== undefined : false;
        if (next === rest && canMove === movable && !opening) return;
        rest = next;
        movable = canMove;
        options.onRest?.(next, canMove, byUser);
    };
    // How far down the sheet rests partly open, or `undefined` when it can't (or is too short).
    const partialOffset = (surface: HTMLElement) => {
        if (!options.partial?.()) return undefined;
        const offset = sheetPartialOffset(
            surface.getBoundingClientRect().height,
            surface.ownerDocument.documentElement.clientHeight,
        );
        return offset > 0 ? offset : undefined;
    };
    const restOffset = (surface: HTMLElement) =>
        rest === "partial" ? (partialOffset(surface) ?? 0) : 0;
    // Where `place` last put it.
    let placed = 0;
    const place = (surface: HTMLElement, at: number) => {
        placed = at;
        if (at === 0) surface.style.removeProperty("translate");
        else surface.style.translate = `0 ${at}px`;
    };
    // Settles to where it rests, on the sheet's own transition started at `velocity` (pixels per
    // millisecond, down).
    const settleTo = (velocity: number) => {
        const surface = sheet();
        if (!surface) return;
        stopSettle?.();
        const to = restOffset(surface);
        surface.style.removeProperty("transition");
        stopSettle = settleTransition(
            surface,
            "translate",
            to - offset,
            velocity,
            options.spring,
        );
        place(surface, to);
    };

    const isHandleTarget = (
        target: EventTarget | null,
        surface: HTMLElement | null | undefined,
    ) => {
        if (element !== surface) return true;
        const handleEl = options.handle?.();
        return (
            handleEl != null &&
            target instanceof Node &&
            handleEl.contains(target)
        );
    };

    const canDragSurface = (
        dy: number,
        from: number,
        target: EventTarget | null,
        surface: HTMLElement | null | undefined,
    ) =>
        sheetCanDragSurface(
            dy,
            from,
            !(surface && hasScrolledAncestor(target, surface)),
        );

    // Each time it opens, it starts where it rests: partly open when it can, at once, so it
    // rises from its edge to there.
    let opens: MutationObserver | undefined;
    const watch = () => {
        const surface = sheet();
        if (!surface || opens) return;
        const open = () => {
            stopSettle?.();
            setRest(
                partialOffset(surface) === undefined
                    ? "expanded"
                    : (options.opening?.() ?? "partial"),
                true,
            );
            surface.style.transition = "none";
            place(surface, restOffset(surface));
            // oxlint-disable-next-line typescript/no-meaningless-void-operator -- forces a style recalculation, which the read result isn't needed for
            void getComputedStyle(surface).translate;
            surface.style.removeProperty("transition");
        };
        opens = new MutationObserver((records) => {
            const state = surface.getAttribute("data-state");
            if (
                state === "open" &&
                records.some((record) => record.oldValue !== "open")
            )
                open();
        });
        opens.observe(surface, {
            attributes: true,
            attributeFilter: ["data-state"],
            attributeOldValue: true,
        });
        if (surface.getAttribute("data-state") === "open") open();
        if (typeof ResizeObserver !== "undefined") {
            resizes = new ResizeObserver(replace);
            resizes.observe(surface);
        }
        view = surface.ownerDocument.defaultView ?? undefined;
        view?.addEventListener("resize", replace);
    };
    // A resize (its content, or the window) moves where it rests partly open, or leaves it too
    // short to: it's placed there again at once, unless it's being dragged.
    let resizes: ResizeObserver | undefined;
    let view: Window | undefined;
    const replace = () => {
        const surface = sheet();
        if (
            !surface ||
            start?.dragging === true ||
            surface.getAttribute("data-state") !== "open"
        )
            return;
        setRest(partialOffset(surface) === undefined ? "expanded" : rest);
        const to = restOffset(surface);
        if (to === placed) return;
        stopSettle?.();
        surface.style.transition = "none";
        place(surface, to);
        if (start && !start.dragging) {
            start.from = to;
            offset = to;
        }
        // oxlint-disable-next-line typescript/no-meaningless-void-operator -- forces a style recalculation, which the read result isn't needed for
        void getComputedStyle(surface).translate;
        surface.style.removeProperty("transition");
    };
    // The element can be in place before the binding has the sheet.
    queueMicrotask(watch);

    // Closing: it holds where the drag let go of it, and its exit runs from there. If the
    // binding finds it still open once it has rendered the close, the app refused it, so it
    // settles back; otherwise it's placed where it rests once it opens again.
    const leave = (velocity: number) =>
        asker.ask(
            onClose,
            () => dismiss(() => settleTo(0)),
            () => settleTo(velocity),
        );

    const onDown = (event: PointerEvent) => {
        if (
            event.button !== 0 ||
            event.defaultPrevented ||
            start?.dragging === true
        )
            return;
        clearSwallow();
        watch();
        const surface = sheet();
        if (surface?.getAttribute("data-state") === "closed") return;
        if (surface && isNestedOverlayTarget(event.target, surface)) return;
        const onHandle = isHandleTarget(event.target, surface);
        if (onHandle) {
            asker.cancel();
            // Capture on the handle at pointerdown so fast moves off the surface aren't lost,
            // while avoiding surface-level capture that could retarget a handle click.
            try {
                (options.handle?.() ?? element).setPointerCapture?.(
                    event.pointerId,
                );
            } catch {}
        } else {
            if (options.surface?.() === false) return;
            // Only touch drags the sheet body: mouse selects text, and pen lacks `touchmove`
            // cancellation so native vertical panning would cancel the gesture mid-drag.
            if (event.pointerType !== "touch") return;
            if (surface && isSliderTarget(event.target, surface)) return;
        }
        const from = surface ? restOffset(surface) : 0;
        start = {
            x: event.clientX,
            y: event.clientY,
            id: event.pointerId,
            from,
            onHandle,
            target: event.target,
            down: event,
        };
        speed.reset();
        speed.add(event.clientY, event.timeStamp);
        offset = from;
    };
    const onMove = (event: PointerEvent) => {
        if (start?.id !== event.pointerId || start.dragging === false) return;
        if (start.dragging === undefined && start.down.defaultPrevented) {
            start.dragging = false;
            return;
        }
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        const surface = sheet();
        if (start.dragging === undefined) {
            if (start.onHandle) {
                speed.add(event.clientY, event.timeStamp);
                if (Math.abs(dy) <= HANDLE_SLOP) return;
                start.dragging = true;
            } else {
                speed.add(event.clientY, event.timeStamp);
                if (Math.max(Math.abs(dx), Math.abs(dy)) < SURFACE_SLOP) return;
                if (
                    Math.abs(dy) <= Math.abs(dx) ||
                    !canDragSurface(dy, start.from, start.target, surface)
                ) {
                    start.dragging = false;
                    return;
                }
                asker.cancel();
                start.dragging = true;
                try {
                    element.setPointerCapture?.(event.pointerId);
                } catch {}
            }
        } else {
            speed.add(event.clientY, event.timeStamp);
        }
        offset = Math.max(0, start.from + dy);
        if (surface) {
            stopSettle?.();
            surface.style.translate = `0 ${offset}px`;
            surface.style.transition = "none";
        }
    };
    const onUp = (event: PointerEvent) => {
        if (start?.id !== event.pointerId) return;
        const wasDragging = start.dragging === true;
        const surface = sheet();
        const height = surface?.getBoundingClientRect().height ?? 0;
        speed.add(event.clientY, event.timeStamp);
        // In pixels per millisecond.
        const velocity = speed.velocity() / 1000;
        start = undefined;
        if (!wasDragging) return;
        clearSwallow();
        swallow = swallowNextClick(element);
        swallowTimer = setTimeout(clearSwallow, 0);
        const to = sheetRelease({
            offset,
            velocity,
            height,
            partial: surface ? partialOffset(surface) : undefined,
        });
        if (to === "closed") leave(velocity);
        else {
            setRest(to, false, true);
            settleTo(velocity);
        }
    };
    const onCancel = (event: PointerEvent) => {
        if (start?.id !== event.pointerId) return;
        const wasDragging = start.dragging === true;
        start = undefined;
        if (wasDragging) settleTo(0);
    };
    const onWindowUp = (event: PointerEvent) => {
        if (start && !start.dragging && event.pointerId === start.id)
            start = undefined;
    };
    // Prevent native scroll / pull-to-refresh from cancelling a touch drag on the surface while
    // leaving upward drags (when fully open) and scrolled-down drags to scroll natively.
    const onTouchMove = (event: TouchEvent) => {
        if (!start || start.dragging === false || event.touches.length !== 1)
            return;
        if (start.dragging === undefined && start.down.defaultPrevented) {
            start.dragging = false;
            return;
        }
        if (start.dragging === true) {
            event.preventDefault();
            return;
        }
        if (start.onHandle) return;
        const touch = event.touches[0]!;
        const dx = touch.clientX - start.x;
        const dy = touch.clientY - start.y;
        if (
            Math.abs(dy) > Math.abs(dx) &&
            canDragSurface(dy, start.from, start.target, sheet())
        )
            event.preventDefault();
    };
    // A press on the handle of a sheet that can rest partly open moves it between partly and
    // fully open, rather than closing it.
    const toggle = (): boolean => {
        const surface = sheet();
        if (!surface || partialOffset(surface) === undefined) return false;
        offset = restOffset(surface);
        setRest(rest === "partial" ? "expanded" : "partial", false, true);
        settleTo(0);
        return true;
    };
    const onClick = (event: MouseEvent) => {
        if (element === sheet()) return;
        if (toggle()) event.stopPropagation();
    };

    const win = element.ownerDocument.defaultView;
    element.addEventListener("pointerdown", onDown);
    element.addEventListener("pointermove", onMove);
    element.addEventListener("pointerup", onUp);
    element.addEventListener("pointercancel", onCancel);
    element.addEventListener("touchmove", onTouchMove, { passive: false });
    element.addEventListener("click", onClick);
    win?.addEventListener("pointerup", onWindowUp);
    win?.addEventListener("pointercancel", onWindowUp);
    const stop = () => {
        element.removeEventListener("pointerdown", onDown);
        element.removeEventListener("pointermove", onMove);
        element.removeEventListener("pointerup", onUp);
        element.removeEventListener("pointercancel", onCancel);
        element.removeEventListener("touchmove", onTouchMove);
        element.removeEventListener("click", onClick);
        win?.removeEventListener("pointerup", onWindowUp);
        win?.removeEventListener("pointercancel", onWindowUp);
        opens?.disconnect();
        resizes?.disconnect();
        view?.removeEventListener("resize", replace);
        stopSettle?.();
        clearSwallow();
        asker.cancel();
        const surface = sheet();
        surface?.style.removeProperty("translate");
        surface?.style.removeProperty("transition");
    };
    const moveTo = (next: SheetRest) => {
        const surface = sheet();
        if (
            !surface ||
            start?.dragging === true ||
            surface.getAttribute("data-state") !== "open"
        )
            return;
        if (next === rest || partialOffset(surface) === undefined) return;
        offset = restOffset(surface);
        setRest(next);
        if (start && !start.dragging) {
            start.from = restOffset(surface);
            offset = start.from;
        }
        settleTo(0);
    };
    return Object.assign(stop, { rest: moveTo, toggle });
};
