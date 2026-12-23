// React Native FSM runner, native effect host drivers, and RN prop normalizer.
// Zero DOM dependencies.

import type {
    Machine,
    MachineProps,
    MachineSchema,
    PartRegistry,
    SchemaHost,
    Service,
} from "@pureform/fsm-core";
import type {
    DismissLayerOptions,
    DismissLayer,
    Focus,
    FsmHost,
    LiveAnnounce,
    Measure,
    PartTarget,
    Presence,
    Rect,
    Timer,
} from "@pureform/fsm-host";
import { useBaseMachine, usePartRef } from "@pureform/fsm-react";

export { usePartRef };

export interface NativeFocusableHandle {
    focus?(): void;
    blur?(): void;
    isFocused?(): boolean;
}

export interface NativeMeasurableHandle {
    measureInWindow?(
        callback: (x: number, y: number, width: number, height: number) => void,
    ): void;
}

export interface NativeAccessibilityAdapter {
    announceForAccessibility?(message: string): void;
}

const nativeLayers: DismissLayerOptions[] = [];

/** Dismisses the top-most registered native overlay layer (e.g., on Modal `onRequestClose`
 *  or Android hardware back button). Returns true if a layer handled the dismiss. */
export function dismissTopNativeLayer(): boolean {
    const top = nativeLayers[nativeLayers.length - 1];
    if (!top || top.closeOnEscape === false) return false;
    top.onEscape?.();
    top.onDismiss?.();
    return true;
}

export function createNativeDismissLayer(): DismissLayer {
    return {
        register(options) {
            nativeLayers.push(options);
            return () => {
                const idx = nativeLayers.indexOf(options);
                if (idx !== -1) nativeLayers.splice(idx, 1);
            };
        },
    };
}

export function createNativeFocus(parts: PartRegistry): Focus {
    const resolve = (
        partOrTarget: PartTarget,
    ): NativeFocusableHandle | null => {
        const target =
            typeof partOrTarget === "string"
                ? parts.get(partOrTarget)
                : partOrTarget;
        return target && typeof target === "object"
            ? (target as NativeFocusableHandle)
            : null;
    };

    return {
        focus(partOrTarget) {
            resolve(partOrTarget)?.focus?.();
        },
        blur(partOrTarget) {
            resolve(partOrTarget)?.blur?.();
        },
        isFocusWithin(partOrTarget) {
            return Boolean(resolve(partOrTarget)?.isFocused?.());
        },
    };
}

export function createNativeTimer(): Timer {
    return {
        setTimeout(callback, delayMs) {
            const id = globalThis.setTimeout(callback, delayMs);
            return () => globalThis.clearTimeout(id);
        },
        setInterval(callback, intervalMs) {
            const id = globalThis.setInterval(callback, intervalMs);
            return () => globalThis.clearInterval(id);
        },
        requestFrame(callback) {
            if (typeof requestAnimationFrame === "function") {
                const id = requestAnimationFrame(() => callback());
                return () => cancelAnimationFrame(id);
            }
            const id = globalThis.setTimeout(callback, 16);
            return () => globalThis.clearTimeout(id);
        },
        now: () => Date.now(),
    };
}

/** Measures a native view ref asynchronously via `measureInWindow`. */
export function measureNativeView(
    handle: NativeMeasurableHandle | null | undefined,
): Promise<Rect | null> {
    if (!handle?.measureInWindow) return Promise.resolve(null);
    return new Promise((resolve) => {
        handle.measureInWindow!((x, y, width, height) => {
            resolve({ x, y, width, height });
        });
    });
}

export function createNativeMeasure(parts: PartRegistry): Measure {
    const cache = new Map<
        string,
        { handle: NativeMeasurableHandle; rect: Rect }
    >();

    return {
        measure(partOrTarget) {
            if (typeof partOrTarget !== "string") return null;
            const handle = parts.get<NativeMeasurableHandle>(partOrTarget);
            if (!handle) {
                cache.delete(partOrTarget);
                return null;
            }
            const cached = cache.get(partOrTarget);
            if (cached && cached.handle !== handle) {
                cache.delete(partOrTarget);
            }
            handle.measureInWindow?.((x, y, width, height) => {
                if (
                    parts.get<NativeMeasurableHandle>(partOrTarget) === handle
                ) {
                    cache.set(partOrTarget, {
                        handle,
                        rect: { x, y, width, height },
                    });
                }
            });
            return cache.get(partOrTarget)?.rect ?? null;
        },
    };
}

export function createNativeLiveAnnounce(
    adapter?: NativeAccessibilityAdapter,
): LiveAnnounce {
    return {
        announce(message) {
            adapter?.announceForAccessibility?.(message);
        },
    };
}

export function createNativePresence(): Presence {
    return {
        waitForExit(_partOrTarget, onExitComplete) {
            onExitComplete();
            return () => {};
        },
    };
}

export function createNativeHost(
    parts: PartRegistry,
    options?: {
        readonly accessibility?: NativeAccessibilityAdapter | undefined;
    },
): FsmHost {
    return {
        focus: createNativeFocus(parts),
        dismissLayer: createNativeDismissLayer(),
        timer: createNativeTimer(),
        measure: createNativeMeasure(parts),
        liveAnnounce: createNativeLiveAnnounce(options?.accessibility),
        presence: createNativePresence(),
    };
}

/** Runs an `@pureform/fsm-core` machine in React Native with native effect host. */
export function useMachine<T extends MachineSchema>(
    machine: Machine<T>,
    props: MachineProps<T> = {},
): Service<T> {
    return useBaseMachine(machine, props, {
        createHost: (parts) =>
            createNativeHost(parts) as unknown as Partial<SchemaHost<T>>,
    });
}

/** Extracts a normalized key name from a React Native hardware keyboard event. */
export function hardwareKeyFromNativeEvent(event: {
    readonly key?: string | undefined;
    readonly nativeEvent?: { readonly key?: string | undefined } | undefined;
}): string | null {
    return event.nativeEvent?.key ?? event.key ?? null;
}

const isEventKey = (key: string): boolean =>
    key.length > 2 && key.startsWith("on") && key[2] === key[2]!.toUpperCase();

const applyNativeRef = (ref: unknown, node: unknown): (() => void) | void => {
    if (typeof ref === "function") {
        const cleanup = (ref as (n: unknown) => unknown)(node);
        return typeof cleanup === "function"
            ? (cleanup as () => void)
            : undefined;
    }
    if (ref && typeof ref === "object") {
        (ref as { current: unknown }).current = node;
    }
    return undefined;
};

/** Merges built-in RN props with consumer RN props:
 *  - Consumer event handlers run BEFORE built-in handlers; `defaultPrevented` cancels built-in.
 *  - `style` values are combined as RN style arrays `[builtin, consumer]` (or a composed function for Pressable style callbacks).
 *  - `ref` callbacks/objects are composed, preserving React 19 callback-ref cleanups. */
export function mergeNativeProps<T extends Record<string, unknown>>(
    builtin: T,
    consumer?: Record<string, unknown> | undefined,
): T {
    if (!consumer) return builtin;
    const result: Record<string, unknown> = { ...builtin };

    for (const key of Object.keys(consumer)) {
        const consumerVal = consumer[key];
        if (consumerVal === undefined) continue;
        const builtinVal = result[key];

        if (key === "style" && builtinVal !== undefined) {
            if (
                typeof builtinVal === "function" ||
                typeof consumerVal === "function"
            ) {
                result[key] = (state: unknown) => [
                    typeof builtinVal === "function"
                        ? (builtinVal as (s: unknown) => unknown)(state)
                        : builtinVal,
                    typeof consumerVal === "function"
                        ? (consumerVal as (s: unknown) => unknown)(state)
                        : consumerVal,
                ];
            } else {
                result[key] = [builtinVal, consumerVal];
            }
            continue;
        }

        if (key === "ref" && builtinVal !== undefined) {
            result[key] = (node: unknown) => {
                const cleanupBuiltin = applyNativeRef(builtinVal, node);
                const cleanupConsumer = applyNativeRef(consumerVal, node);
                if (cleanupBuiltin || cleanupConsumer) {
                    return () => {
                        if (cleanupBuiltin) cleanupBuiltin();
                        else applyNativeRef(builtinVal, null);
                        if (cleanupConsumer) cleanupConsumer();
                        else applyNativeRef(consumerVal, null);
                    };
                }
                return undefined;
            };
            continue;
        }

        if (
            isEventKey(key) &&
            typeof builtinVal === "function" &&
            typeof consumerVal === "function"
        ) {
            result[key] = (...args: unknown[]) => {
                (consumerVal as (...a: unknown[]) => void)(...args);
                const first = args[0] as
                    | { defaultPrevented?: boolean }
                    | undefined;
                if (!first?.defaultPrevented) {
                    (builtinVal as (...a: unknown[]) => void)(...args);
                }
            };
            continue;
        }

        result[key] = consumerVal;
    }

    return result as T;
}
