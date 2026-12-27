// `usePresence(open)`: whether an overlay is present, on Zag's presence machine: open, or closed
// with its exit animation still running. Give `ref` the element that animates (the surface); the
// overlay's parts hide once presence lets it go, at once when no animation runs (an unstyled
// surface).

import { connectPresenceWeb } from "@pureform/binding-web";
import { useMachine as useFsmMachine } from "@pureform/fsm-solid-web";
import * as presence from "@pureform/machines/presence";
import { type Accessor, createEffect, createMemo } from "solid-js";

/** An overlay's presence. */
export interface Presence {
    /** Open, or closed with its exit animation still running. */
    readonly present: Accessor<boolean>;
    /** The element whose animation presence waits for. */
    readonly ref: (element: HTMLElement) => void;
}

/** Whether an overlay with this `open` state is present. `onShow` runs with the surface once it
 *  shows, and may return what undoes it, which runs as it stops showing. */
export function usePresence(
    open: Accessor<boolean>,
    onShow?: (surface: HTMLElement) => (() => void) | void,
): Presence {
    const service = useFsmMachine(presence.machine, () => ({
        present: open(),
    }));
    const api = createMemo(() => connectPresenceWeb(service));
    let node: HTMLElement | undefined;
    // The machine starts once the tree settles, after the surface's ref runs, so it's given the
    // surface each time it shows.
    createEffect(api, (current) => {
        if (!current.present || !node) return;
        current.setNode(node);
        return onShow?.(node) ?? undefined;
    });
    // Short-circuit when `open()` is true so `present` does not subscribe to
    // `api().present` until the overlay closes, avoiding a Solid 2 effect-relay tear.
    const present = createMemo(() => open() || api().present);
    return {
        present,
        ref: (element) => {
            node = element;
        },
    };
}
