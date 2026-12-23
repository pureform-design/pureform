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
    normalizeReactProps,
    useMachine as useFsmMachine,
} from "@pureform/fsm-react-web";
import * as timePicker from "@pureform/machines/time-picker";
import { useEffect, useId } from "react";

import { useControllable } from "./controllable";
import { useDirection } from "./provider";

/** The time-picker machine's API. */
export type TimeApi = TimePickerWebApi;

/** Runs the time-picker machine for a Root, the time and the view controllable. */
export function useTimeMachine(
    component: string,
    props: TimePickerRootOwnProps,
): TimeApi {
    const id = useId();
    const dir = useDirection();
    const value = useControllable<"value", string, TimeValueChangeDetails>(
        component,
        "value",
        props,
    );
    const service = useFsmMachine(timePicker.machine, {
        id,
        dir,
        ...timeMachineProps(props),
        view: props.view,
        defaultView: props.defaultView,
        onViewChange: props.onViewChange,
        ...value.machineProps,
    });
    const { parts } = service;
    useEffect(() => attachTimePickerWeb({ parts }), [parts]);
    return connectTimePickerWeb(service, normalizeReactProps);
}
