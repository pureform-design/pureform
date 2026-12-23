// React Native FSM runner, native effect port drivers, and RN prop normalizer.
// Zero DOM dependencies.

import type {
    DismissLayerOptions,
    DismissLayerPort,
    FocusPort,
    FsmPorts,
    LiveAnnouncePort,
    Machine,
    MachineProps,
    MachineSchema,
    MeasurePort,
    PartRegistry,
    PresencePort,
    Rect,
    SchemaPorts,
    Service,
    TimerPort,
} from "@pureform/fsm-core";
import { useBaseMachine, usePartRef } from "@pureform/fsm-react-utils";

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

export function createNativeDismissLayerPort(): DismissLayerPort {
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

export function createNativeFocusPort(parts: PartRegistry): FocusPort {
    const resolve = (
        partOrTarget: string | unknown,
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

export function createNativeTimerPort(): TimerPort {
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

export function createNativeMeasurePort(parts: PartRegistry): MeasurePort {
    const cache = new Map<string, Rect>();

    return {
        measure(partOrTarget) {
            if (typeof partOrTarget !== "string") return null;
            const handle = parts.get<NativeMeasurableHandle>(partOrTarget);
            handle?.measureInWindow?.((x, y, width, height) => {
                cache.set(partOrTarget, { x, y, width, height });
            });
            return cache.get(partOrTarget) ?? null;
        },
    };
}

export function createNativeLiveAnnouncePort(
    adapter?: NativeAccessibilityAdapter,
): LiveAnnouncePort {
    return {
        announce(message) {
            adapter?.announceForAccessibility?.(message);
        },
    };
}

export function createNativePresencePort(): PresencePort {
    return {
        waitForExit(_partOrTarget, onExitComplete) {
            onExitComplete();
            return () => {};
        },
    };
}

export function createNativePorts(
    parts: PartRegistry,
    options?: {
        readonly accessibility?: NativeAccessibilityAdapter | undefined;
    },
): FsmPorts {
    return {
        focus: createNativeFocusPort(parts),
        dismissLayer: createNativeDismissLayerPort(),
        timer: createNativeTimerPort(),
        measure: createNativeMeasurePort(parts),
        liveAnnounce: createNativeLiveAnnouncePort(options?.accessibility),
        presence: createNativePresencePort(),
    };
}

/** Runs an `@pureform/fsm-core` machine in React Native with native effect ports. */
export function useMachine<T extends MachineSchema>(
    machine: Machine<T>,
    props: MachineProps<T> = {},
): Service<T> {
    return useBaseMachine(machine, props, {
        createPorts: (parts) =>
            createNativePorts(parts) as unknown as Partial<SchemaPorts<T>>,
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

/** Merges built-in RN props with consumer RN props:
 *  - Consumer event handlers run BEFORE built-in handlers; `defaultPrevented` cancels built-in.
 *  - `style` values are combined as RN style arrays `[builtin, consumer]`.
 *  - `ref` callbacks/objects are composed. */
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
            result[key] = [builtinVal, consumerVal];
            continue;
        }

        if (key === "ref" && builtinVal !== undefined) {
            result[key] = (node: unknown) => {
                if (typeof builtinVal === "function") builtinVal(node);
                else if (builtinVal && typeof builtinVal === "object") {
                    (builtinVal as { current: unknown }).current = node;
                }
                if (typeof consumerVal === "function") consumerVal(node);
                else if (consumerVal && typeof consumerVal === "object") {
                    (consumerVal as { current: unknown }).current = node;
                }
            };
            continue;
        }

        if (
            isEventKey(key) &&
            typeof builtinVal === "function" &&
            typeof consumerVal === "function"
        ) {
            result[key] = (event: { defaultPrevented?: boolean }) => {
                (consumerVal as (e: unknown) => void)(event);
                if (!event?.defaultPrevented) {
                    (builtinVal as (e: unknown) => void)(event);
                }
            };
            continue;
        }

        result[key] = consumerVal;
    }

    return result as T;
}
