// `usePresence(open)`: whether an overlay is present, on Zag's presence machine: open, or closed
// with its exit animation still running. Give `ref` the element that animates (the surface); the
// overlay's parts hide once presence lets it go, at once when no animation runs (an unstyled
// surface).

import { overlayPresent } from "@pureform/binding-core";
import { connectPresenceWeb } from "@pureform/binding-web";
import { useMachine } from "@pureform/fsm-react-web";
import * as presence from "@pureform/machines/presence";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";

/** An overlay's presence. */
export interface Presence {
    /** Open, or closed with its exit animation still running. */
    readonly present: boolean;
    /** The element whose animation presence waits for. */
    readonly ref: (element: HTMLElement | null) => void;
}

/** Whether an overlay with this `open` state is present. `onShow` runs with the surface once it
 *  shows, and may return what undoes it, which runs as it stops showing. */
export function usePresence(
    open: boolean,
    onShow?: (surface: HTMLElement) => (() => void) | void,
): Presence {
    const service = useMachine(presence.machine, { present: open });
    const api = connectPresenceWeb(service);
    const [node, setNode] = useState<HTMLElement | null>(null);
    const ref = useCallback((element: HTMLElement | null) => {
        setNode(element);
    }, []);
    // The machine starts after the surface's ref runs, so it's given the surface each time it
    // shows or mounts (e.g. when a portalled surface attaches on the commit after initial render).
    const shown = api.present;
    const show = useRef(onShow);
    // oxlint-disable-next-line react/refs -- the latest onShow is kept in a ref, which the layout effect calls
    show.current = onShow;
    useLayoutEffect(() => {
        if (!shown || !node) return;
        api.setNode(node);
        return show.current?.(node) ?? undefined;
        // oxlint-disable-next-line react-hooks/exhaustive-deps -- runs when the surface shows or mounts; the api is new each render
    }, [shown, node]);
    const present = overlayPresent(open, api.present);
    return useMemo(() => ({ present, ref }), [present, ref]);
}
