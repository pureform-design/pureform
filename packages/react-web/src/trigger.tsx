// Shared ready-made overlay trigger renderer: supports a label/node rendered inside a default
// `Button`, a render function `(props) => ReactNode` invoked directly (without remounting inline
// arrow functions), or an explicit `slotProps.trigger.as` override (even when `trigger` is
// omitted).

import {
    hasSlotAs,
    isPresent,
    type ReadyMadeTrigger as ReadyMadeTriggerProp,
} from "@pureform/binding-core";
import type { ReactNode } from "react";

import { Button } from "./button";
import { asRoot } from "./parts";
import type { PartProps } from "./props";

export interface ReadyMadeTriggerProps {
    readonly trigger: ReadyMadeTriggerProp<ReactNode> | undefined;
    readonly slot: PartProps;
    readonly part: (props: any) => ReactNode;
}

export function ReadyMadeTrigger({
    trigger,
    slot,
    part: Part,
}: ReadyMadeTriggerProps): ReactNode {
    if (typeof trigger === "function") {
        return <Part {...slot} render={trigger} />;
    }
    if (hasSlotAs(slot)) {
        return <Part {...slot}>{trigger}</Part>;
    }
    if (isPresent(trigger)) {
        return <Part as={Button} label={trigger} {...asRoot(slot)} />;
    }
    return null;
}
