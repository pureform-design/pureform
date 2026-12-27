// Mutual exclusivity for anchored dropdowns in Solid: registers an open dropdown with the shared
// `DropdownGroup` and exposes its id via context so nested dropdowns (submenus, or dropdowns inside
// a Popover) keep their enclosing ancestor open.

import { sharedDropdownGroup } from "@pureform/binding-core";
import type { JSX } from "@solidjs/web";
import {
    type Accessor,
    createContext,
    createEffect,
    createMemo,
    untrack,
    useContext,
} from "solid-js";

const DropdownParentContext = createContext<Accessor<symbol> | null>(null);

/** Provides an enclosing dropdown's id so nested dropdowns (such as submenus or dropdowns inside a
 *  Popover) keep this ancestor open when they open. */
export function DropdownParentProvider(props: {
    readonly id: symbol;
    readonly children: JSX.Element;
}): JSX.Element {
    const id = createMemo(() => props.id);
    return (
        <DropdownParentContext value={id}>
            {props.children}
        </DropdownParentContext>
    );
}

/** Registers a dropdown with the shared exclusivity group while `open()` is `true`, closing any
 *  other open dropdown outside its ancestor chain. Returns this dropdown's id for
 *  `DropdownParentProvider`. */
export function useExclusiveDropdown(
    open: Accessor<boolean>,
    close: () => void,
): symbol {
    const id = Symbol("dropdown");
    const parentContext = useContext(DropdownParentContext);
    // An ancestor's id never changes, so reading it once, untracked, is correct.
    const parentId = parentContext ? untrack(parentContext) : undefined;
    // Memoize so the effect only reacts to actual open/closed transitions rather than every
    // unrelated `api()` recomputation (e.g. highlight or placement updates while open).
    const isOpen = createMemo(open);
    createEffect(isOpen, (currentlyOpen) => {
        if (!currentlyOpen) return;
        // Suppress Zag's layerStack cascade-dismiss while closing unrelated siblings: if two
        // sibling dropdowns started open before the first closed, Zag's layerStack may treat the
        // second as nested under the first and try to dismiss it when the first leaves the stack.
        // Solid's `useMachine` dispatches `send()` via `queueMicrotask`, so keep the guard active
        // through the microtask queued by `close()`.
        const preventCascade = (event: Event) => event.preventDefault();
        document.addEventListener(
            "layer:request-dismiss",
            preventCascade,
            true,
        );
        try {
            sharedDropdownGroup.open({ id, parentId, close });
        } finally {
            queueMicrotask(() =>
                document.removeEventListener(
                    "layer:request-dismiss",
                    preventCascade,
                    true,
                ),
            );
        }
        return () => sharedDropdownGroup.close(id);
    });
    return id;
}
