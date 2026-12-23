// What the components on the button machine share: Root's machine, with its id, the provider's
// direction, and the controllable `selected` of a toggle.

import type {
    ButtonBehaviorProps,
    InteractionSourceProps,
} from "@pureform/binding-core";
import type { MutableInteractionSource } from "@pureform/binding-core/interaction";
import { connectButtonWeb } from "@pureform/binding-web";
import type { ButtonWebApi } from "@pureform/binding-web";
import {
    normalizeReactProps,
    useMachine,
    usePartRef,
} from "@pureform/fsm-react-web";
import * as button from "@pureform/machines/button";
import { type RefCallback, useId } from "react";

import { useControllable } from "./controllable";
import { useOwnInteractionSource } from "./interaction";
import { useDirection } from "./provider";

/** Runs the button machine for a Root: `machineProps` are the contract's (`buttonMachineProps`,
 *  `fabMachineProps`), and `selected` comes from `props` through `useControllable`. `component`
 *  names it in the development warning. */
export function usePressable(
    component: string,
    props: Pick<
        ButtonBehaviorProps,
        "selected" | "defaultSelected" | "onSelectedChange"
    > &
        InteractionSourceProps,
    machineProps: Partial<button.Props>,
): {
    readonly api: ButtonWebApi;
    readonly source: MutableInteractionSource | undefined;
    readonly rootRef: RefCallback<HTMLElement>;
} {
    const id = useId();
    const dir = useDirection();
    const selected = useControllable<"selected", boolean>(
        component,
        "selected",
        props,
    );
    const source = useOwnInteractionSource(props.interactionSource);
    const service = useMachine(button.machine, {
        id,
        interactionSource: source,
        dir,
        ...machineProps,
        ...selected.machineProps,
    });
    const rootRef = usePartRef(service, "root") as RefCallback<HTMLElement>;
    return {
        api: connectButtonWeb(service, normalizeReactProps),
        source,
        rootRef,
    };
}
