// Platform-agnostic interaction source hooks for React.

import {
    createInteractionSource,
    IDLE_INTERACTION_STATE,
} from "@pureform/binding-core/interaction";
import type {
    InteractionSource,
    InteractionState,
    MutableInteractionSource,
} from "@pureform/binding-core/interaction";
import { useCallback, useState, useSyncExternalStore } from "react";

/** A stable interaction source, the same on every render: share it between components
 *  (`interactionSource={source}`), observe it with `useInteractionState`, or emit to it. */
export function useInteractionSource(): MutableInteractionSource {
    return useState(createInteractionSource)[0];
}

/** What a source's interactions add up to, following each change: hovered, focused, pressed,
 *  dragged. Idle on the server and while hydrating. */
export function useInteractionState(
    source: InteractionSource,
): InteractionState {
    const subscribe = useCallback(
        (onChange: () => void) => source.subscribe(() => onChange()),
        [source],
    );
    return useSyncExternalStore(
        subscribe,
        () => source.state,
        () => IDLE_INTERACTION_STATE,
    );
}
