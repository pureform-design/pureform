// Mutual exclusivity for anchored dropdowns in React: registers an open dropdown with the shared
// `DropdownGroup` and exposes its id via context so nested dropdowns (submenus, or dropdowns inside
// a Popover) keep their enclosing ancestor open.

import { sharedDropdownGroup } from "@pureform/binding-core";
import {
    createContext,
    useContext,
    useLayoutEffect,
    useRef,
    useState,
} from "react";
import type { ReactNode } from "react";

const DropdownParentContext = createContext<symbol | undefined>(undefined);

/** Provides an enclosing dropdown's id so nested dropdowns (such as submenus or dropdowns inside a
 *  Popover) keep this ancestor open when they open. */
export function DropdownParentProvider({
    id,
    children,
}: {
    readonly id: symbol;
    readonly children: ReactNode;
}): ReactNode {
    return (
        <DropdownParentContext.Provider value={id}>
            {children}
        </DropdownParentContext.Provider>
    );
}

/** Registers a dropdown with the shared exclusivity group while `open` is `true`, closing any
 *  other open dropdown outside its ancestor chain. Returns this dropdown's id for
 *  `DropdownParentProvider`. */
export function useExclusiveDropdown(open: boolean, close: () => void): symbol {
    const [id] = useState(() => Symbol("dropdown"));
    const parentId = useContext(DropdownParentContext);
    const latestClose = useRef(close);
    useLayoutEffect(() => {
        latestClose.current = close;
    });
    useLayoutEffect(() => {
        if (!open) return;
        // Suppress Zag's layerStack cascade-dismiss while closing unrelated siblings: if two
        // sibling dropdowns mounted open before the first closed, Zag's layerStack may treat the
        // second as nested under the first and try to dismiss it when the first leaves the stack.
        const preventCascade = (event: Event) => event.preventDefault();
        document.addEventListener(
            "layer:request-dismiss",
            preventCascade,
            true,
        );
        try {
            sharedDropdownGroup.open({
                id,
                parentId,
                close: () => latestClose.current(),
            });
        } finally {
            document.removeEventListener(
                "layer:request-dismiss",
                preventCascade,
                true,
            );
        }
        return () => sharedDropdownGroup.close(id);
    }, [open, id, parentId]);
    return id;
}
