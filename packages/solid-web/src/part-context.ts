// Web wrapper over `@pureform/solid`'s `createPartContext`, formatting missing-Root errors with
// `@pureform/binding-web`'s `outsideRootMessage`.

import { outsideRootMessage } from "@pureform/binding-web";
import {
    createPartContext as createBasePartContext,
    type PartContext,
} from "@pureform/solid";

export type { PartContext };

/** Creates the context a compound component's Root shares with its parts. `component` names it
 *  in the error a part outside Root throws: `createPartContext<…>("Button")`. `root` names the
 *  part that provides it, when that isn't Root. */
export function createPartContext<T>(
    component: string,
    root?: string,
): PartContext<T> {
    return createBasePartContext<T>(component, root, outsideRootMessage);
}
