import { createMachine } from "@pureform/fsm-core";

import {
    dialHand,
    dialTurnAt,
    formatTime,
    localeHourCycle,
    localePeriods,
    MIDNIGHT,
    nearestTurn,
    parseField,
    parseTime,
    periodOf,
    timeAtPoint,
    withPeriod,
} from "./time-picker.time";
import type { Time, TimeView } from "./time-picker.time";
import type {
    ResolvedTimePickerProps,
    TimePickerMachine,
    TimePickerProps,
    TimePickerSchema,
} from "./time-picker.types";

const sameTime = (a: Time, b: Time | undefined) =>
    a.hour === b?.hour && a.minute === b.minute;

/** Material's time picker and time input machine (platform-agnostic, zero-DOM). */
export const machine: TimePickerMachine = createMachine<TimePickerSchema>({
    id: "time-picker",

    props({ props }) {
        return {
            ...props,
            id: props.id ?? "time-picker",
            defaultValue: props.defaultValue ?? "00:00",
            defaultView: props.defaultView ?? "hour",
        };
    },

    initialState: () => "idle",

    entry: ["cancelDrag"],
    exit: ["cleanupDrag"],

    refs: () => ({
        dragCleanup: null,
    }),

    context({ prop, bindable }) {
        return {
            value: bindable<Time>(() => ({
                defaultValue: parseTime(prop("defaultValue")) ?? MIDNIGHT,
                value:
                    prop("value") === undefined
                        ? undefined
                        : (parseTime(prop("value")) ?? MIDNIGHT),
                isEqual: sameTime,
                onChange(time) {
                    prop("onValueChange")?.({ value: formatTime(time), time });
                },
            })),
            view: bindable<TimeView>(() => ({
                defaultValue: prop("defaultView"),
                value: prop("view"),
                onChange(view) {
                    prop("onViewChange")?.({ view });
                },
            })),
            hourText: bindable<string | null>(() => ({ defaultValue: null })),
            minuteText: bindable<string | null>(() => ({ defaultValue: null })),
            dragTurn: bindable<number | null>(() => ({ defaultValue: null })),
            handTurn: bindable<number>(() => ({
                defaultValue: dialHand(
                    parseTime(prop("value") ?? prop("defaultValue")) ??
                        MIDNIGHT,
                    prop("view") ?? prop("defaultView"),
                    prop("hourCycle") ?? localeHourCycle(prop("locale")),
                ).turn,
            })),
        };
    },

    computed: {
        hourCycle: ({ prop }) =>
            prop("hourCycle") ?? localeHourCycle(prop("locale")),
        periods: ({ prop }) => localePeriods(prop("locale")),
        translations: ({ prop }) => {
            const given = prop("translations");
            return {
                hour: given?.hour ?? "Hour",
                minute: given?.minute ?? "Minute",
                period: given?.period ?? "Period",
            };
        },
        interactive: ({ prop }) => !prop("disabled") && !prop("readOnly"),
    },

    on: {
        "VALUE.SET": {
            guard: ({ computed }) => computed("interactive"),
            actions: ["setValue"],
        },
        "VIEW.SET": { actions: ["setView"] },
        "PERIOD.SET": {
            guard: ({ computed }) => computed("interactive"),
            actions: ["setPeriod"],
        },
        "FIELD.TYPE": { actions: ["typeField"] },
        "FIELD.BLUR": { actions: ["clearField"] },
    },

    // The hand turns to each new value or view the short way round, unless a pointer turns it.
    watch({ track, action, context, computed, send }) {
        track(
            () => [
                formatTime(context.get("value")),
                context.get("view"),
                context.get("dragTurn"),
            ],
            () => action(["turnHandToValue"]),
        );
        track(
            () => [computed("interactive")],
            () => {
                if (!computed("interactive")) {
                    send({ type: "DIAL.POINTER_CANCEL" });
                }
            },
        );
    },

    states: {
        idle: {
            on: {
                "DIAL.POINTER_DOWN": {
                    guard: ({ computed }) => computed("interactive"),
                    target: "dragging",
                    actions: ["setValue"],
                },
            },
        },
        dragging: {
            exit: ["cleanupDrag"],
            on: {
                "DIAL.POINTER_MOVE": [
                    {
                        guard: ({ computed }) => computed("interactive"),
                        actions: ["setValue", "setDragTurn"],
                    },
                    {
                        target: "idle",
                        actions: ["clearDragTurn"],
                    },
                ],
                "DIAL.POINTER_UP": [
                    {
                        guard: ({ computed }) => computed("interactive"),
                        target: "idle",
                        actions: ["setValue", "clearDragTurn", "moveToMinutes"],
                    },
                    {
                        target: "idle",
                        actions: ["clearDragTurn"],
                    },
                ],
                "DIAL.POINTER_CANCEL": {
                    target: "idle",
                    actions: ["clearDragTurn"],
                },
            },
        },
    },

    implementations: {
        actions: {
            setValue({ context, computed, event }) {
                if (event.type === "VALUE.SET") {
                    context.set("value", event.time);
                    return;
                }
                if (
                    event.type !== "DIAL.POINTER_DOWN" &&
                    event.type !== "DIAL.POINTER_MOVE" &&
                    event.type !== "DIAL.POINTER_UP"
                ) {
                    return;
                }
                const point = event.point;
                if (!point) return;
                context.set(
                    "value",
                    timeAtPoint(
                        context.get("value"),
                        context.get("view"),
                        computed("hourCycle"),
                        point.x,
                        point.y,
                    ),
                );
            },
            setDragTurn({ context, event }) {
                if (event.type !== "DIAL.POINTER_MOVE") return;
                const turn = dialTurnAt(event.point.x, event.point.y);
                context.set("dragTurn", turn);
                context.set(
                    "handTurn",
                    nearestTurn(turn, context.get("handTurn")),
                );
            },
            turnHandToValue({ context, computed }) {
                if (context.get("dragTurn") !== null) return;
                const { turn } = dialHand(
                    context.get("value"),
                    context.get("view"),
                    computed("hourCycle"),
                );
                context.set(
                    "handTurn",
                    nearestTurn(turn, context.get("handTurn")),
                );
            },
            clearDragTurn({ context }) {
                context.set("dragTurn", null);
            },
            cancelDrag({ state, send }) {
                if (state.matches("dragging")) {
                    send({ type: "DIAL.POINTER_CANCEL" });
                }
            },
            cleanupDrag({ refs }) {
                const cleanup = refs.get("dragCleanup");
                refs.set("dragCleanup", null);
                cleanup?.();
            },
            setView({ context, event }) {
                if (event.type !== "VIEW.SET") return;
                context.set("view", event.view);
            },
            moveToMinutes({ context }) {
                if (context.get("view") === "hour") {
                    context.set("view", "minute");
                }
            },
            setPeriod({ context, event }) {
                if (event.type !== "PERIOD.SET") return;
                context.set(
                    "value",
                    withPeriod(context.get("value"), event.period),
                );
            },
            typeField({ context, computed, event }) {
                if (event.type !== "FIELD.TYPE") return;
                const { view, text } = event;
                context.set(view === "hour" ? "hourText" : "minuteText", text);
                if (!computed("interactive")) return;
                const time = context.get("value");
                const value = parseField(
                    text,
                    view,
                    computed("hourCycle"),
                    periodOf(time.hour),
                );
                if (value === undefined) return;
                context.set(
                    "value",
                    view === "hour"
                        ? { ...time, hour: value }
                        : { ...time, minute: value },
                );
            },
            clearField({ context, event }) {
                if (event.type !== "FIELD.BLUR") return;
                context.set(
                    event.view === "hour" ? "hourText" : "minuteText",
                    null,
                );
            },
        },
    },
});
