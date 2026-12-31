import { createMachine } from "@pureform/fsm-core";

import type { AccordionMachine, AccordionSchema } from "./accordion.types";

const sameValues = (a: readonly string[], b: readonly string[]): boolean =>
    a.length === b.length && a.every((item, idx) => item === b[idx]);

export const machine: AccordionMachine = createMachine<AccordionSchema>({
    id: "accordion",
    props({ props }) {
        return {
            id: props.id ?? "accordion",
            dir: props.dir ?? "ltr",
            ids: props.ids ?? {},
            orientation: props.orientation ?? "vertical",
            multiple: props.multiple ?? false,
            collapsible: props.collapsible ?? false,
            value: props.value ? [...props.value] : undefined,
            defaultValue: props.defaultValue ? [...props.defaultValue] : [],
            disabled: props.disabled ?? false,
            onValueChange: props.onValueChange,
            onFocusChange: props.onFocusChange,
            itemInteractionSource: props.itemInteractionSource,
        };
    },

    initialState() {
        return "idle";
    },

    context({ bindable, prop }) {
        return {
            value: bindable<string[]>(() => ({
                defaultValue: prop("defaultValue"),
                value: prop("value"),
                isEqual: sameValues,
                onChange(value) {
                    prop("onValueChange")?.({ value });
                },
            })),
            focusedValue: bindable<string | null>(() => ({
                defaultValue: null,
                onChange(value) {
                    prop("onFocusChange")?.({ value });
                },
            })),
        };
    },

    states: {
        idle: {
            on: {
                "TRIGGER.CLICK": {
                    guard: "isEnabled",
                    actions: ["toggleItem"],
                },
                "TRIGGER.FOCUS": {
                    guard: "isEnabled",
                    target: "focused",
                    actions: ["focusItem"],
                },
                "TRIGGER.BLUR": {
                    actions: ["blurItem"],
                },
                "VALUE.SET": {
                    actions: ["setValue"],
                },
            },
        },
        focused: {
            on: {
                "TRIGGER.CLICK": {
                    guard: "isEnabled",
                    actions: ["toggleItem"],
                },
                "TRIGGER.FOCUS": {
                    guard: "isEnabled",
                    actions: ["focusItem"],
                },
                "TRIGGER.BLUR": {
                    target: "idle",
                    actions: ["blurItem"],
                },
                "VALUE.SET": {
                    actions: ["setValue"],
                },
            },
        },
    },

    implementations: {
        guards: {
            isEnabled({ prop }) {
                return !prop("disabled");
            },
        },

        actions: {
            toggleItem({ context, event, prop }) {
                if (event.type !== "TRIGGER.CLICK") return;
                const current = context.get("value");
                const isExpanded = current.includes(event.value);
                if (prop("multiple")) {
                    const next = isExpanded
                        ? current.filter((v) => v !== event.value)
                        : [...current, event.value];
                    context.set("value", next);
                    return;
                }
                if (isExpanded) {
                    if (prop("collapsible")) {
                        context.set("value", []);
                    }
                    return;
                }
                context.set("value", [event.value]);
            },
            focusItem({ context, event }) {
                if (event.type !== "TRIGGER.FOCUS") return;
                context.set("focusedValue", event.value);
            },
            blurItem({ context }) {
                context.set("focusedValue", null);
            },
            setValue({ context, event, prop }) {
                if (event.type !== "VALUE.SET") return;
                const next =
                    !prop("multiple") && event.value.length > 1
                        ? event.value.slice(0, 1)
                        : [...event.value];
                context.set("value", next);
            },
        },
    },
});
