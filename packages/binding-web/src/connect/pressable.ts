// What a pressable web element emits, for parts that are their own buttons or links (cards, list
// items, snackbar buttons, app surfaces using `useIndication`): pressed by pointer, Enter, or
// Space (Enter only on a link), and hovered and focused.

import { isOwnFocusEvent } from "@pureform/fsm-web";
import type { InteractionEmitter } from "@pureform/machines/interaction";

import type { WebNormalizeProps } from "./button";

const isPressKey = (key: string, element: Element) =>
    key === "Enter" || (key === " " && !element.matches("a[href]"));

/** Chains `extra`'s event handlers after `props`'s on a shallow copy. */
function chainProps<T extends Record<string, unknown>>(
    props: T,
    extra: Record<string, unknown>,
): T {
    const chained: Record<string, unknown> = { ...props };
    for (const [key, added] of Object.entries(extra)) {
        const own = chained[key];
        chained[key] =
            typeof own === "function" && typeof added === "function"
                ? (...args: unknown[]) => {
                      own(...args);
                      added(...args);
                  }
                : (own ?? added);
    }
    return chained as T;
}

/** `props` with the handlers that emit an element's interactions to `emitter` chained after its
 *  own, normalized for React or Solid via `normalize`. */
export function pressableItemProps<P extends Record<string, unknown>>(
    props: P,
    emitter: InteractionEmitter,
    disabled: boolean,
    normalize: WebNormalizeProps,
): P {
    if (disabled) emitter.disabled();
    return chainProps(
        props,
        normalize({
            onClick(event: {
                readonly detail?: number;
                readonly currentTarget: Element;
            }) {
                if (!disabled) emitter.click(event, event.currentTarget);
            },
            onPointerDown(event: {
                readonly button: number;
                readonly pointerType: string;
                readonly clientX: number;
                readonly clientY: number;
                readonly currentTarget: Element;
            }) {
                if (disabled) return;
                emitter.pointerDown(event, event.currentTarget);
            },
            onPointerMove(event: {
                readonly pointerType: string;
                readonly currentTarget: Element;
            }) {
                if (disabled) return;
                emitter.pointerOver(event, event.currentTarget);
            },
            onPointerLeave(event: { readonly currentTarget: Element }) {
                emitter.hoverExit(event.currentTarget);
            },
            onKeyDown(event: {
                readonly key: string;
                readonly repeat: boolean;
                readonly currentTarget: Element;
            }) {
                if (disabled || !isPressKey(event.key, event.currentTarget)) {
                    return;
                }
                emitter.keyDown(event, event.currentTarget);
            },
            onKeyUp(event: {
                readonly key: string;
                readonly currentTarget: Element;
            }) {
                if (!isPressKey(event.key, event.currentTarget)) return;
                emitter.keyUp(event.currentTarget);
            },
            onFocus(event: {
                readonly target: EventTarget | null;
                readonly currentTarget: Element;
            }) {
                if (!isOwnFocusEvent(event)) return;
                emitter.focusIn(event.currentTarget);
            },
            onBlur(event: {
                readonly target: EventTarget | null;
                readonly currentTarget: Element;
            }) {
                if (!isOwnFocusEvent(event)) return;
                emitter.blur(event.currentTarget);
            },
        }),
    );
}
