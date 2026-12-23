// DOM event helpers and consumer-first prop composition for @pureform/fsm-web.

const claimedEvents = new WeakSet<object>();

const unwrapNativeEvent = (event: object): object =>
    (event as { nativeEvent?: object }).nativeEvent ?? event;

/** Marks a DOM event as claimed by an inner pureform widget so outer widgets ignore it. */
export function claimEvent(event: object): void {
    claimedEvents.add(unwrapNativeEvent(event));
}

/** Returns true if an inner widget has already claimed this event. */
export function isEventClaimed(event: object): boolean {
    return claimedEvents.has(unwrapNativeEvent(event));
}

/** Claims an event if not yet claimed: returns true for the first (innermost) widget, false after. */
export function tryClaimEvent(event: object): boolean {
    const native = unwrapNativeEvent(event);
    if (claimedEvents.has(native)) return false;
    claimedEvents.add(native);
    return true;
}

/** Converts a boolean condition to a DOM presence data attribute (`""` or `undefined`). */
export const dataAttr = (condition: boolean | undefined): "" | undefined =>
    condition ? "" : undefined;

/** Returns true when `:focus-visible` matches the element. */
export function isFocusVisible(element: Element | null | undefined): boolean {
    if (!element) return false;
    try {
        return element.matches(":focus-visible");
    } catch {
        return false;
    }
}

/** Maps a DOM `PointerEvent.pointerType` to pureform's `PointerKind`. */
export const pointerKind = (
    pointerType: string | undefined,
): "mouse" | "pen" | "touch" | "virtual" =>
    pointerType === "mouse" || pointerType === "pen" || pointerType === "touch"
        ? pointerType
        : "virtual";

/** Returns true if a focus/blur event originated from the element itself (not a descendant). */
export function isOwnFocusEvent(
    event:
        | FocusEvent
        | { target: EventTarget | null; currentTarget: EventTarget | null },
): boolean {
    return event.target === event.currentTarget;
}

/** Runs the consumer handler BEFORE the machine's built-in handler.
 *  If the consumer calls `event.preventDefault()`, the built-in handler is skipped. */
export function composeEventHandlers<E extends { defaultPrevented?: boolean }>(
    consumerHandler?: ((event: E) => void) | undefined,
    builtinHandler?: ((event: E) => void) | undefined,
): ((event: E) => void) | undefined {
    if (!consumerHandler) return builtinHandler;
    if (!builtinHandler) return consumerHandler;
    return (event: E) => {
        consumerHandler(event);
        if (!event.defaultPrevented) {
            builtinHandler(event);
        }
    };
}

/** Merges multiple callback refs into one. */
export function composeRefs<T>(
    ...refs: Array<
        ((value: T | null) => void) | { current: T | null } | undefined | null
    >
): (value: T | null) => void {
    return (value) => {
        for (const ref of refs) {
            if (!ref) continue;
            if (typeof ref === "function") {
                ref(value);
            } else {
                ref.current = value;
            }
        }
    };
}

const isEventKey = (key: string): boolean =>
    key.length > 2 && key.startsWith("on") && key[2] === key[2]!.toUpperCase();

/** Merges built-in machine web props with consumer props:
 *  - Consumer event handlers run BEFORE built-in handlers; `preventDefault()` cancels built-in.
 *  - `class` / `className` are concatenated.
 *  - `style` objects are merged (consumer overrides built-in).
 *  - `ref` callbacks/objects are composed.
 *  - Other consumer props override built-in props unless `undefined`. */
export function mergeWebProps<T extends Record<string, unknown>>(
    builtin: T,
    consumer?: Record<string, unknown> | undefined,
): T {
    if (!consumer) return builtin;
    const result: Record<string, unknown> = { ...builtin };

    for (const key of Object.keys(consumer)) {
        const consumerVal = consumer[key];
        if (consumerVal === undefined) continue;

        const builtinVal = result[key];

        if (key === "ref") {
            result[key] = composeRefs(
                builtinVal as ((v: unknown) => void) | undefined,
                consumerVal as ((v: unknown) => void) | undefined,
            );
            continue;
        }

        if (key === "class" || key === "className") {
            if (
                typeof builtinVal === "string" &&
                typeof consumerVal === "string"
            ) {
                result[key] = `${builtinVal} ${consumerVal}`.trim();
            } else {
                result[key] = consumerVal;
            }
            continue;
        }

        if (key === "style") {
            if (
                builtinVal &&
                consumerVal &&
                typeof builtinVal === "object" &&
                typeof consumerVal === "object"
            ) {
                result[key] = {
                    ...(builtinVal as Record<string, unknown>),
                    ...(consumerVal as Record<string, unknown>),
                };
            } else {
                result[key] = consumerVal;
            }
            continue;
        }

        if (
            isEventKey(key) &&
            typeof builtinVal === "function" &&
            typeof consumerVal === "function"
        ) {
            result[key] = composeEventHandlers(
                consumerVal as (e: { defaultPrevented?: boolean }) => void,
                builtinVal as (e: { defaultPrevented?: boolean }) => void,
            );
            continue;
        }

        result[key] = consumerVal;
    }

    return result as T;
}
