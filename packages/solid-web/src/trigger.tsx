// Shared ready-made overlay trigger renderer: supports a label/node rendered inside a default
// `Button`, a render function `(props) => Element` receiving the merged trigger props, or an
// explicit `slotProps.trigger.as` override (even when `trigger` is omitted).

import {
    hasSlotAs,
    isPresent,
    type ReadyMadeTrigger as ReadyMadeTriggerProp,
} from "@pureform/binding-core";
import type { JSX, ValidComponent } from "@solidjs/web";
import { createMemo, Show } from "solid-js";

import { Button } from "./button";
import { asRoot } from "./parts";
import type { PartProps } from "./props";

export interface ReadyMadeTriggerProps {
    readonly trigger: ReadyMadeTriggerProp<JSX.Element> | undefined;
    readonly slot: PartProps;
    readonly part: (props: any) => JSX.Element;
}

export function ReadyMadeTrigger(props: ReadyMadeTriggerProps): JSX.Element {
    const Part = props.part;
    const trigger = createMemo(() => props.trigger);
    return (
        <Show
            when={typeof trigger() === "function"}
            fallback={
                <Show
                    when={hasSlotAs(props.slot)}
                    fallback={
                        <Show when={isPresent(trigger())}>
                            <Part
                                as={Button}
                                label={trigger()}
                                {...asRoot(props.slot)}
                            />
                        </Show>
                    }
                >
                    <Part {...props.slot}>{trigger()}</Part>
                </Show>
            }
        >
            <Part {...props.slot} as={trigger() as ValidComponent} />
        </Show>
    );
}
