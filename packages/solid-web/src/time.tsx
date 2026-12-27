// What the time picker and the time input share: the machine with its controllable time.

import type {
    TimePickerRootOwnProps,
    TimeValueChangeDetails,
} from "@pureform/binding-core";
import {
    attachTimePickerWeb,
    connectTimePickerWeb,
    timeMachineProps,
    type TimePickerWebApi,
} from "@pureform/binding-web";
import {
    normalizeSolidProps,
    useMachine as useFsmMachine,
} from "@pureform/fsm-solid-web";
import * as timePicker from "@pureform/machines/time-picker";
import {
    type Accessor,
    createEffect,
    createMemo,
    createUniqueId,
} from "solid-js";

import { useControllable } from "./controllable";
import { useDirection } from "./provider";

export type TimeApi = TimePickerWebApi;

/** Runs the time-picker machine for a Root, the time and the view controllable. Shared with the
 *  time input. */
export function useTimeMachine(
    component: string,
    props: TimePickerRootOwnProps,
): Accessor<TimeApi> {
    const id = createUniqueId();
    const dir = useDirection();
    const value = useControllable<"value", string, TimeValueChangeDetails>(
        component,
        "value",
        props,
    );
    const service = useFsmMachine(timePicker.machine, () => ({
        id,
        dir: dir(),
        ...timeMachineProps(props),
        view: props.view,
        defaultView: props.defaultView,
        onViewChange: props.onViewChange,
        ...value.machineProps(),
    }));
    createEffect(
        () => service,
        (s) => attachTimePickerWeb(s),
    );
    return createMemo(() => connectTimePickerWeb(service, normalizeSolidProps));
}
