// Mutual exclusivity for anchored dropdowns in React Native: registers an open dropdown with the
// shared `DropdownGroup` and exposes its id via context so nested dropdowns (such as a Select or
// Menu inside a Popover) keep their enclosing ancestor open.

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

/** Provides an enclosing dropdown's id so nested dropdowns (such as dropdowns rendered inside a
 *  Popover's portal) keep this ancestor open when they open. */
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
        sharedDropdownGroup.open({
            id,
            parentId,
            close: () => latestClose.current(),
        });
        return () => sharedDropdownGroup.close(id);
    }, [open, id, parentId]);
    return id;
}
