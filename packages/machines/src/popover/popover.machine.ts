import { createMachine } from "@pureform/fsm-core";
import type { Placement } from "@pureform/fsm-host";

import type { PopoverMachine, PopoverSchema } from "./popover.types";

export const machine: PopoverMachine = createMachine<PopoverSchema>({
    id: "popover",

    props({ props }) {
        return {
            ...props,
            id: props.id ?? "popover",
            dir: props.dir ?? "ltr",
            defaultOpen: props.defaultOpen ?? false,
            modal: props.modal ?? false,
            portalled: props.portalled ?? false,
            autoFocus: props.autoFocus ?? true,
            restoreFocus: props.restoreFocus ?? true,
            closeOnEscape: props.closeOnEscape ?? true,
            closeOnInteractOutside: props.closeOnInteractOutside ?? true,
            positioning: {
                placement: "bottom-start",
                ...props.positioning,
            },
        };
    },

    initialState({ prop }) {
        return (prop("open") ?? prop("defaultOpen")) ? "open" : "closed";
    },

    context({ bindable, prop }) {
        return {
            currentPlacement: bindable<Placement>(() => ({
                defaultValue: prop("positioning").placement ?? "bottom-start",
            })),
            skipRestoreFocus: bindable<boolean>(() => ({
                defaultValue: false,
            })),
            triggerValue: bindable<string | null>(() => ({
                defaultValue: prop("defaultTriggerValue") ?? null,
                value: prop("triggerValue"),
                onChange(value) {
                    prop("onTriggerValueChange")?.({ value });
                },
            })),
        };
    },

    watch({ track, action, prop }) {
        track(
            () => [prop("open")],
            () => {
                action(["toggleVisibility"]);
            },
        );
    },

    on: {
        "TRIGGER_VALUE.SET": {
            actions: ["setTriggerValue"],
        },
        "POSITIONING.SET": {
            actions: ["setCurrentPlacement"],
        },
    },

    states: {
        closed: {
            on: {
                OPEN: [
                    {
                        guard: "isOpenControlled",
                        actions: [
                            "setTriggerValue",
                            "clearSkipRestoreFocus",
                            "invokeOnOpen",
                        ],
                    },
                    {
                        target: "open",
                        actions: [
                            "setTriggerValue",
                            "clearSkipRestoreFocus",
                            "invokeOnOpen",
                        ],
                    },
                ],
                TOGGLE: [
                    {
                        guard: "isOpenControlled",
                        actions: [
                            "setTriggerValue",
                            "clearSkipRestoreFocus",
                            "invokeOnOpen",
                        ],
                    },
                    {
                        target: "open",
                        actions: [
                            "setTriggerValue",
                            "clearSkipRestoreFocus",
                            "invokeOnOpen",
                        ],
                    },
                ],
                "CONTROLLED.OPEN": {
                    target: "open",
                    actions: ["clearSkipRestoreFocus"],
                },
            },
        },
        open: {
            tags: ["open"],
            on: {
                CLOSE: [
                    {
                        guard: "isOpenControlled",
                        actions: ["setSkipRestoreFocus", "invokeOnClose"],
                    },
                    {
                        target: "closed",
                        actions: ["setSkipRestoreFocus", "invokeOnClose"],
                    },
                ],
                TOGGLE: [
                    {
                        guard: "isDifferentTriggerValue",
                        actions: ["setTriggerValue"],
                    },
                    {
                        guard: "isOpenControlled",
                        actions: ["clearSkipRestoreFocus", "invokeOnClose"],
                    },
                    {
                        target: "closed",
                        actions: ["clearSkipRestoreFocus", "invokeOnClose"],
                    },
                ],
                "CONTROLLED.CLOSE": { target: "closed" },
                "POSITIONING.SET": { actions: ["setCurrentPlacement"] },
            },
        },
    },

    implementations: {
        guards: {
            isOpenControlled({ prop }) {
                return prop("open") !== undefined;
            },
            isDifferentTriggerValue({ context, event }) {
                if (event.type !== "TOGGLE" || event.value === undefined) {
                    return false;
                }
                return context.get("triggerValue") !== event.value;
            },
        },
        actions: {
            invokeOnOpen({ prop }) {
                prop("onOpenChange")?.({ open: true });
            },
            invokeOnClose({ prop }) {
                prop("onOpenChange")?.({ open: false });
            },
            setTriggerValue({ context, event }) {
                if (
                    event.type === "TRIGGER_VALUE.SET" ||
                    ((event.type === "OPEN" || event.type === "TOGGLE") &&
                        event.value !== undefined)
                ) {
                    context.set("triggerValue", event.value ?? null);
                }
            },
            setSkipRestoreFocus({ context, event }) {
                if (event.type === "CLOSE") {
                    context.set(
                        "skipRestoreFocus",
                        event.restoreFocus === false,
                    );
                }
            },
            clearSkipRestoreFocus({ context }) {
                context.set("skipRestoreFocus", false);
            },
            setCurrentPlacement({ context, event }) {
                if (event.type === "POSITIONING.SET") {
                    context.set("currentPlacement", event.placement);
                }
            },
            toggleVisibility({ prop, state, send }) {
                const controlled = prop("open");
                if (controlled === undefined) return;
                const isOpen = state.matches("open");
                if (controlled && !isOpen) {
                    send({ type: "CONTROLLED.OPEN" });
                } else if (!controlled && isOpen) {
                    send({ type: "CONTROLLED.CLOSE" });
                }
            },
        },
    },
});
