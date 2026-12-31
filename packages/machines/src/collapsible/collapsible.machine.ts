import { createMachine } from "@pureform/fsm-core";

import type {
    CollapsibleMachine,
    CollapsibleSchema,
    CollapsibleSize,
} from "./collapsible.types";

export const machine: CollapsibleMachine = createMachine<CollapsibleSchema>({
    id: "collapsible",
    props({ props }) {
        return {
            id: props.id ?? "collapsible",
            dir: props.dir ?? "ltr",
            ids: props.ids ?? {},
            open: props.open,
            defaultOpen: props.defaultOpen ?? false,
            disabled: props.disabled ?? false,
            collapsible: props.collapsible ?? true,
            collapsedHeight: props.collapsedHeight,
            collapsedWidth: props.collapsedWidth,
            trackTabbableElements: props.trackTabbableElements ?? false,
            onOpenChange: props.onOpenChange,
            onExitComplete: props.onExitComplete,
        };
    },

    initialState({ prop }) {
        const open = prop("open") ?? prop("defaultOpen");
        return open ? "open" : "closed";
    },

    context({ bindable }) {
        return {
            size: bindable<CollapsibleSize>(() => ({
                defaultValue: { width: 0, height: 0 },
                isEqual: (a, b) => a.width === b.width && a.height === b.height,
            })),
            initial: bindable<boolean>(() => ({
                defaultValue: true,
            })),
            measureRequested: bindable<number>(() => ({
                defaultValue: 0,
            })),
        };
    },

    computed: {
        hasCollapsedSize({ prop }) {
            return (
                prop("collapsedHeight") !== undefined ||
                prop("collapsedWidth") !== undefined
            );
        },
    },

    watch({ track, prop, send }) {
        track(
            () => [prop("open")],
            () => {
                const controlled = prop("open");
                if (controlled === undefined) return;
                send({
                    type: controlled ? "CONTROLLED.OPEN" : "CONTROLLED.CLOSE",
                });
            },
        );
    },

    on: {
        "SIZE.MEASURE": {
            actions: ["setSize"],
        },
        MEASURE: {
            actions: ["requestMeasure"],
        },
    },

    states: {
        closed: {
            on: {
                "CONTROLLED.OPEN": {
                    target: "open",
                    actions: ["clearInitial"],
                },
                OPEN: [
                    {
                        guard: "isOpenControlledAndEnabled",
                        actions: ["invokeOnOpen"],
                    },
                    {
                        guard: "isNotDisabled",
                        target: "open",
                        actions: ["clearInitial", "invokeOnOpen"],
                    },
                ],
                TOGGLE: [
                    {
                        guard: "isOpenControlledAndEnabled",
                        actions: ["invokeOnOpen"],
                    },
                    {
                        guard: "isNotDisabled",
                        target: "open",
                        actions: ["clearInitial", "invokeOnOpen"],
                    },
                ],
            },
        },

        open: {
            on: {
                "CONTROLLED.CLOSE": {
                    target: "closing",
                    actions: ["clearInitial"],
                },
                CLOSE: [
                    {
                        guard: "isOpenControlledAndCollapsible",
                        actions: ["invokeOnClose"],
                    },
                    {
                        guard: "canClose",
                        target: "closing",
                        actions: ["clearInitial", "invokeOnClose"],
                    },
                ],
                TOGGLE: [
                    {
                        guard: "isOpenControlledAndCollapsible",
                        actions: ["invokeOnClose"],
                    },
                    {
                        guard: "canClose",
                        target: "closing",
                        actions: ["clearInitial", "invokeOnClose"],
                    },
                ],
            },
        },

        closing: {
            on: {
                "CONTROLLED.OPEN": {
                    target: "open",
                    actions: ["clearInitial"],
                },
                OPEN: [
                    {
                        guard: "isOpenControlledAndEnabled",
                        actions: ["invokeOnOpen"],
                    },
                    {
                        guard: "isNotDisabled",
                        target: "open",
                        actions: ["clearInitial", "invokeOnOpen"],
                    },
                ],
                TOGGLE: [
                    {
                        guard: "isOpenControlledAndEnabled",
                        actions: ["invokeOnOpen"],
                    },
                    {
                        guard: "isNotDisabled",
                        target: "open",
                        actions: ["clearInitial", "invokeOnOpen"],
                    },
                ],
                "ANIMATION.END": {
                    target: "closed",
                    actions: ["invokeOnExitComplete"],
                },
            },
        },
    },

    implementations: {
        guards: {
            isNotDisabled({ prop }) {
                return !prop("disabled");
            },
            isOpenControlled({ prop }) {
                return prop("open") !== undefined;
            },
            isOpenControlledAndEnabled({ prop }) {
                return prop("open") !== undefined && !prop("disabled");
            },
            isOpenControlledAndCollapsible({ prop }) {
                return (
                    prop("open") !== undefined &&
                    !prop("disabled") &&
                    prop("collapsible")
                );
            },
            canClose({ prop }) {
                return !prop("disabled") && prop("collapsible");
            },
        },

        actions: {
            clearInitial({ context }) {
                if (context.get("initial")) {
                    context.set("initial", false);
                }
            },
            setSize({ context, event }) {
                if (event.type !== "SIZE.MEASURE") return;
                context.set("size", {
                    width: Math.max(0, event.width),
                    height: Math.max(0, event.height),
                });
            },
            requestMeasure({ context }) {
                context.set(
                    "measureRequested",
                    context.get("measureRequested") + 1,
                );
            },
            invokeOnOpen({ prop }) {
                prop("onOpenChange")?.({ open: true });
            },
            invokeOnClose({ prop }) {
                prop("onOpenChange")?.({ open: false });
            },
            invokeOnExitComplete({ prop }) {
                prop("onExitComplete")?.();
            },
        },
    },
});
