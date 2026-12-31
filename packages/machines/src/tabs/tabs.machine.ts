import { createMachine } from "@pureform/fsm-core";

import type { TabsMachine, TabsSchema } from "./tabs.types";

export const machine: TabsMachine = createMachine<TabsSchema>({
    id: "tabs",
    props({ props }) {
        return {
            id: props.id ?? "tabs",
            dir: props.dir ?? "ltr",
            ids: props.ids ?? {},
            orientation: props.orientation ?? "horizontal",
            activationMode: props.activationMode ?? "automatic",
            value: props.value,
            defaultValue: props.defaultValue ?? null,
            loopFocus: props.loopFocus ?? true,
            deselectable: props.deselectable ?? false,
            composite: props.composite ?? true,
            translations: props.translations,
            navigate: props.navigate,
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
            value: bindable<string | null>(() => ({
                defaultValue: prop("defaultValue"),
                value: prop("value"),
                onChange(value) {
                    prop("onValueChange")?.({ value });
                },
            })),
            focusedValue: bindable<string | null>(() => ({
                defaultValue: null,
                onChange(focusedValue) {
                    prop("onFocusChange")?.({ focusedValue });
                },
            })),
        };
    },

    states: {
        idle: {
            on: {
                "TAB.CLICK": { actions: ["clickTab"] },
                "TAB.FOCUS": { target: "focused", actions: ["focusTab"] },
                "TAB.BLUR": { actions: ["blurTab"] },
                "VALUE.SET": { actions: ["setValue"] },
                "VALUE.CLEAR": { actions: ["clearValue"] },
                "FOCUS.SET": { actions: ["setFocusedValue"] },
            },
        },
        focused: {
            on: {
                "TAB.CLICK": { actions: ["clickTab"] },
                "TAB.FOCUS": { actions: ["focusTab"] },
                "TAB.BLUR": { target: "idle", actions: ["blurTab"] },
                "VALUE.SET": { actions: ["setValue"] },
                "VALUE.CLEAR": { actions: ["clearValue"] },
                "FOCUS.SET": { actions: ["setFocusedValue"] },
            },
        },
    },

    implementations: {
        actions: {
            clickTab({ context, event, prop }) {
                if (event.type !== "TAB.CLICK") return;
                context.set("focusedValue", event.value);
                if (
                    prop("deselectable") &&
                    context.get("value") === event.value
                ) {
                    context.set("value", null);
                } else {
                    context.set("value", event.value);
                }
            },
            focusTab({ context, event, prop }) {
                if (event.type !== "TAB.FOCUS") return;
                context.set("focusedValue", event.value);
                if (prop("activationMode") === "automatic") {
                    context.set("value", event.value);
                }
            },
            blurTab({ context }) {
                context.set("focusedValue", null);
            },
            setValue({ context, event }) {
                if (event.type !== "VALUE.SET") return;
                context.set("value", event.value);
            },
            clearValue({ context }) {
                context.set("value", null);
            },
            setFocusedValue({ context, event }) {
                if (event.type !== "FOCUS.SET") return;
                context.set("focusedValue", event.value);
            },
        },
    },
});
