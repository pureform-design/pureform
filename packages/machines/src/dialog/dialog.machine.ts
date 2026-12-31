import { createMachine } from "@pureform/fsm-core";

import type { DialogMachine, DialogSchema } from "./dialog.types";

export const machine: DialogMachine = createMachine<DialogSchema>({
    id: "dialog",

    props({ props }) {
        const role = props.role ?? "dialog";
        const modal = props.modal ?? true;
        return {
            ...props,
            id: props.id ?? "dialog",
            dir: props.dir ?? "ltr",
            defaultOpen: props.defaultOpen ?? false,
            modal,
            role,
            trapFocus: props.trapFocus ?? modal,
            preventScroll: props.preventScroll ?? modal,
            restoreFocus: props.restoreFocus ?? true,
            closeOnEscape: props.closeOnEscape ?? true,
            closeOnInteractOutside:
                props.closeOnInteractOutside ?? role !== "alertdialog",
        };
    },

    initialState({ prop }) {
        return (prop("open") ?? prop("defaultOpen")) ? "open" : "closed";
    },

    context({ bindable, prop }) {
        return {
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
    },

    states: {
        closed: {
            on: {
                OPEN: [
                    {
                        guard: "isOpenControlled",
                        actions: ["setTriggerValue", "invokeOnOpen"],
                    },
                    {
                        target: "open",
                        actions: ["setTriggerValue", "invokeOnOpen"],
                    },
                ],
                TOGGLE: [
                    {
                        guard: "isOpenControlled",
                        actions: ["setTriggerValue", "invokeOnOpen"],
                    },
                    {
                        target: "open",
                        actions: ["setTriggerValue", "invokeOnOpen"],
                    },
                ],
                "CONTROLLED.OPEN": { target: "open" },
            },
        },
        open: {
            tags: ["open"],
            on: {
                CLOSE: [
                    { guard: "isOpenControlled", actions: ["invokeOnClose"] },
                    { target: "closed", actions: ["invokeOnClose"] },
                ],
                TOGGLE: [
                    {
                        guard: "isDifferentTriggerValue",
                        actions: ["setTriggerValue"],
                    },
                    { guard: "isOpenControlled", actions: ["invokeOnClose"] },
                    { target: "closed", actions: ["invokeOnClose"] },
                ],
                "CONTROLLED.CLOSE": { target: "closed" },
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
