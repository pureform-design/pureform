// Shared Zag-free Web DOM interaction-source handler helper for multi-item pressable surfaces
// (tabs triggers, accordion headers, stepper headers).

import type {
    MutableInteractionSource,
    PointerKind,
    PressOrigin,
} from "@pureform/binding-core/interaction";
import {
    isFocusVisible,
    isOwnFocusEvent,
    pointerKind,
    tryClaimEvent,
} from "@pureform/fsm-web";
import { allocatePressId } from "@pureform/machines/interaction";

interface ItemSurface {
    press: { id: number; pointer: PointerKind } | undefined;
    hovered: boolean;
    focused: boolean | undefined;
    untrack: (() => void) | undefined;
    clickPending: boolean;
    clickTimer: ReturnType<typeof setTimeout> | undefined;
    disabledScheduled: boolean;
    getSource: () => MutableInteractionSource | undefined;
}

const surfacesByService = new WeakMap<object, Map<string, ItemSurface>>();

function serviceKey(service: object): object {
    const refs = (service as { readonly refs?: object }).refs;
    return refs ?? service;
}

function getSurface(
    service: object,
    key: string,
    getSource: () => MutableInteractionSource | undefined,
): ItemSurface {
    const owner = serviceKey(service);
    let map = surfacesByService.get(owner);
    if (!map) {
        map = new Map();
        surfacesByService.set(owner, map);
    }
    let surface = map.get(key);
    if (!surface) {
        surface = {
            press: undefined,
            hovered: false,
            focused: undefined,
            untrack: undefined,
            clickPending: false,
            clickTimer: undefined,
            disabledScheduled: false,
            getSource,
        };
        map.set(key, surface);
    } else {
        surface.getSource = getSource;
    }
    return surface;
}

/** Emits end events (`cancel`, `blur`, `hoverExit`) for all active item surfaces of a service
 *  and clears its tracking state. Call on component unmount so shared interaction sources never
 *  retain stale hovered/focused/pressed flags. */
export function endItemInteractions(service: object): void {
    const owner = serviceKey(service);
    const map = surfacesByService.get(owner);
    if (!map) return;
    for (const surface of map.values()) {
        clearTimeout(surface.clickTimer);
        surface.clickPending = false;
        endPress(surface, surface.getSource, "cancel", undefined);
        if (surface.focused !== undefined) {
            surface.focused = undefined;
            surface.getSource()?.emit({ type: "blur" }, undefined);
        }
        if (surface.hovered) {
            surface.hovered = false;
            surface.getSource()?.emit({ type: "hoverExit" }, undefined);
        }
    }
    surfacesByService.delete(owner);
}

const isPressKey = (key: string) => key === "Enter" || key === " ";

function endPress(
    surface: ItemSurface,
    source: () => MutableInteractionSource | undefined,
    type: "release" | "cancel",
    origin: unknown,
): void {
    surface.untrack?.();
    surface.untrack = undefined;
    const press = surface.press;
    if (!press) return;
    surface.press = undefined;
    source()?.emit({ type, id: press.id }, origin);
    if (press.pointer !== "virtual") {
        clearTimeout(surface.clickTimer);
        surface.clickTimer = setTimeout(() => {
            surface.clickPending = false;
        }, 0);
    }
}

function startPress(
    surface: ItemSurface,
    source: () => MutableInteractionSource | undefined,
    origin: PressOrigin,
    pointer: PointerKind,
    element: unknown,
): void {
    if (surface.press) return;
    if (pointer !== "virtual") {
        clearTimeout(surface.clickTimer);
        surface.clickPending = true;
    }
    const id = allocatePressId();
    surface.press = { id, pointer };
    source()?.emit({ type: "press", id, origin, pointer }, element);
}

/** Chains two optional DOM event handlers into one. */
export function chainHandler<E>(
    first: ((event: E) => void) | undefined,
    second: ((event: E) => void) | undefined,
): ((event: E) => void) | undefined {
    if (!first) return second;
    if (!second) return first;
    return (event: E) => {
        first(event);
        second(event);
    };
}

/** Builds DOM event handlers that emit hover, focus, and pointer/keyboard/virtual press
 *  interactions for one keyed item to its `MutableInteractionSource`. */
export function itemInteractionHandlers(options: {
    readonly service: object;
    readonly key: string;
    readonly disabled: boolean;
    readonly getSource: () => MutableInteractionSource | undefined;
}): Record<string, unknown> {
    const { service, key, disabled, getSource } = options;
    const surface = getSurface(service, key, getSource);

    if (
        disabled &&
        !surface.disabledScheduled &&
        (surface.press || surface.hovered || surface.focused !== undefined)
    ) {
        surface.disabledScheduled = true;
        queueMicrotask(() => {
            surface.disabledScheduled = false;
            endPress(surface, getSource, "cancel", undefined);
            if (surface.focused !== undefined) {
                surface.focused = undefined;
                getSource()?.emit({ type: "blur" }, undefined);
            }
            if (surface.hovered) {
                surface.hovered = false;
                getSource()?.emit({ type: "hoverExit" }, undefined);
            }
        });
    }

    return {
        onPointerMove(event: PointerEvent) {
            if (disabled || event.pointerType === "touch") return;
            if (surface.hovered) return;
            surface.hovered = true;
            getSource()?.emit({ type: "hoverEnter" }, event.currentTarget);
        },
        onPointerLeave(event: PointerEvent) {
            if (!surface.hovered) return;
            surface.hovered = false;
            getSource()?.emit({ type: "hoverExit" }, event.currentTarget);
        },
        onPointerDown(event: PointerEvent) {
            if (disabled) return;
            if (event.button !== 0 && event.pointerType === "mouse") return;
            if (!tryClaimEvent(event)) return;
            const target = event.currentTarget as Element | null;
            startPress(
                surface,
                getSource,
                { x: event.clientX, y: event.clientY },
                pointerKind(event.pointerType),
                target,
            );
            const win = target?.ownerDocument?.defaultView ?? globalThis;
            if (typeof win.addEventListener === "function") {
                const onUp = () =>
                    endPress(surface, getSource, "release", target);
                const onCancel = () =>
                    endPress(surface, getSource, "cancel", target);
                win.addEventListener("pointerup", onUp, { once: true });
                win.addEventListener("pointercancel", onCancel, { once: true });
                surface.untrack = () => {
                    win.removeEventListener("pointerup", onUp);
                    win.removeEventListener("pointercancel", onCancel);
                };
            }
        },
        onKeyDown(event: KeyboardEvent) {
            if (
                disabled ||
                event.repeat ||
                !isPressKey(event.key) ||
                !tryClaimEvent(event)
            ) {
                return;
            }
            startPress(
                surface,
                getSource,
                "center",
                "keyboard",
                event.currentTarget,
            );
        },
        onKeyUp(event: KeyboardEvent) {
            if (!isPressKey(event.key)) return;
            if (surface.press?.pointer !== "keyboard") return;
            endPress(surface, getSource, "release", event.currentTarget);
        },
        onFocus(event: FocusEvent) {
            if (disabled || !isOwnFocusEvent(event)) return;
            const el = event.currentTarget as Element | null;
            const visible = isFocusVisible(el);
            if (surface.focused === visible) return;
            surface.focused = visible;
            getSource()?.emit({ type: "focus", visible }, el);
        },
        onBlur(event: FocusEvent) {
            if (!isOwnFocusEvent(event)) return;
            if (surface.press?.pointer === "keyboard") {
                endPress(surface, getSource, "cancel", event.currentTarget);
            }
            if (surface.focused === undefined) return;
            surface.focused = undefined;
            getSource()?.emit({ type: "blur" }, event.currentTarget);
        },
        onClick(event: MouseEvent) {
            if (disabled || !tryClaimEvent(event)) return;
            if (surface.clickPending) {
                surface.clickPending = false;
                clearTimeout(surface.clickTimer);
                return;
            }
            if (surface.press) return;
            startPress(
                surface,
                getSource,
                "center",
                "virtual",
                event.currentTarget,
            );
            endPress(surface, getSource, "release", event.currentTarget);
        },
    };
}
