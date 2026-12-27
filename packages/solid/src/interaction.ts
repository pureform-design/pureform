// Platform-agnostic interaction source hooks for Solid 2.

import {
    createInteractionSource as createSource,
    IDLE_INTERACTION_STATE,
} from "@pureform/binding-core/interaction";
import type {
    InteractionSource,
    InteractionState,
    MutableInteractionSource,
} from "@pureform/binding-core/interaction";
import {
    type Accessor,
    createEffect,
    createSignal,
    isHydrating,
} from "solid-js";

/** A stable interaction source, to share between components (`interactionSource={source}`),
 *  observe with `useInteractionState`, or emit to. Call it once, in a component's setup. */
export const createInteractionSource = (): MutableInteractionSource =>
    createSource();

/** What a source's interactions add up to, following each change: hovered, focused, pressed,
 *  dragged. Idle while hydrating. */
export function useInteractionState(
    source: InteractionSource,
): Accessor<InteractionState> {
    const [state, setState] = createSignal(
        isHydrating() ? IDLE_INTERACTION_STATE : source.state,
        { ownedWrite: true },
    );
    createEffect(
        () => source,
        (current) => {
            setState(current.state);
            return current.subscribe((_, next) => setState(next));
        },
    );
    return state;
}
