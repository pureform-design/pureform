import { createMachine } from "@pureform/fsm-core";

import type {
    NavigationMachine,
    NavigationProps,
    NavigationSchema,
    ResolvedNavigationProps,
} from "./navigation.types";

/** The navigation machine: tracks the current destination value (controlled or uncontrolled). */
export const machine: NavigationMachine = createMachine<NavigationSchema>({
    id: "navigation",

    props({ props }) {
        return {
            ...props,
            id: props.id ?? "navigation",
        };
    },

    initialState: () => "idle",

    context({ prop, bindable }) {
        return {
            value: bindable<string | null>(() => ({
                defaultValue: prop("defaultValue") ?? null,
                value: prop("value"),
                onChange(value) {
                    prop("onValueChange")?.({ value });
                },
            })),
        };
    },

    on: {
        "ITEM.CLICK": {
            guard: ({ prop }) => !prop("disabled"),
            actions: ["setValue"],
        },
        "VALUE.SET": { actions: ["setValue"] },
    },

    states: { idle: {} },

    implementations: {
        actions: {
            setValue({ context, event }) {
                if (event.type !== "ITEM.CLICK" && event.type !== "VALUE.SET") {
                    return;
                }
                context.set("value", event.value);
            },
        },
    },
});
