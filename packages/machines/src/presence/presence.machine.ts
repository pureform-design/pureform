import { createMachine } from "@pureform/fsm-core";

import type { PresenceMachine, PresenceSchema } from "./presence.types";

export const machine: PresenceMachine = createMachine<PresenceSchema>({
    id: "presence",

    props({ props }) {
        return {
            ...props,
            present: props.present ?? false,
            immediate: props.immediate ?? false,
        };
    },

    initialState({ prop }) {
        return prop("present") ? "mounted" : "unmounted";
    },

    context({ bindable, prop }) {
        return {
            present: bindable<boolean>(() => ({
                defaultValue: prop("present"),
            })),
            initial: bindable<boolean>(() => ({
                defaultValue: false,
            })),
        };
    },

    watch({ track, prop, context, send }) {
        track(
            () => [prop("present")],
            () => {
                const next = prop("present");
                const prev = context.get("present");
                if (next === prev) return;
                context.set("present", next);
                if (!context.get("initial")) {
                    context.set("initial", true);
                }
                send({ type: "PRESENT.CHANGED", present: next });
            },
        );
    },

    states: {
        mounted: {
            tags: ["present"],
            on: {
                "PRESENT.CHANGED": [
                    {
                        guard: ({ event }) =>
                            event.type === "PRESENT.CHANGED" && event.present,
                    },
                    {
                        guard: "isImmediate",
                        target: "unmounted",
                        actions: ["invokeOnExitComplete"],
                    },
                    {
                        target: "unmountSuspended",
                    },
                ],
                "ENTER.COMPLETE": {
                    actions: ["invokeOnEnterComplete"],
                },
                UNMOUNT: {
                    target: "unmounted",
                    actions: ["invokeOnExitComplete"],
                },
            },
        },
        unmountSuspended: {
            tags: ["present"],
            on: {
                "PRESENT.CHANGED": {
                    guard: ({ event }) =>
                        event.type === "PRESENT.CHANGED" && event.present,
                    target: "mounted",
                },
                "ANIMATION.END": {
                    target: "unmounted",
                    actions: ["invokeOnExitComplete"],
                },
                UNMOUNT: {
                    target: "unmounted",
                    actions: ["invokeOnExitComplete"],
                },
            },
        },
        unmounted: {
            on: {
                "PRESENT.CHANGED": {
                    guard: ({ event }) =>
                        event.type === "PRESENT.CHANGED" && event.present,
                    target: "mounted",
                },
            },
        },
    },

    implementations: {
        guards: {
            isImmediate({ prop }) {
                return prop("immediate");
            },
            isPresent({ prop }) {
                return prop("present");
            },
        },
        actions: {
            invokeOnEnterComplete({ prop }) {
                prop("onEnterComplete")?.();
            },
            invokeOnExitComplete({ prop }) {
                prop("onExitComplete")?.();
            },
            syncPresent({ context, prop }) {
                context.set("present", prop("present"));
            },
        },
    },
});
