// The context a compound component's Root shares with its parts. A part outside Root throws,
// naming both.

import { type Context, createContext, useContext } from "solid-js";

/** A Root's context, and the means for its parts to read it. */
export interface PartContext<T> {
    /** Provide it from Root: `<context.Provider value={...}>`. */
    readonly Provider: Context<T | null>;
    /** Read it from a part; throws outside Root. `part` names the part in the error. */
    readonly use: (part: string) => T;
}

const defaultOutsideRootMessage = (
    component: string,
    part: string,
    root = "Root",
): string =>
    `pureform: <${component}.${part}> must be inside <${component}.${root}>.`;

/** Creates the context a compound component's Root shares with its parts. `component` names it
 *  in the error a part outside Root throws: `createPartContext<…>("Button")`. `root` names the
 *  part that provides it, when that isn't Root. */
export function createPartContext<T>(
    component: string,
    root?: string,
    formatMessage: (
        component: string,
        part: string,
        root?: string,
    ) => string = defaultOutsideRootMessage,
): PartContext<T> {
    const Provider = createContext<T | null>(null);
    return {
        Provider,
        use: (part) => {
            const value = useContext(Provider);
            if (value === null)
                throw new Error(formatMessage(component, part, root));
            return value;
        },
    };
}
