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

    context() {
        return {};
    },

    watch({ track, action, prop }) {
        track(
            () => [prop("open")],
            () => {
                action(["toggleVisibility"]);
            },
        );
    },

    states: {
        closed: {
            on: {
                OPEN: [
                    { guard: "isOpenControlled", actions: ["invokeOnOpen"] },
                    { target: "open", actions: ["invokeOnOpen"] },
                ],
                TOGGLE: [
                    { guard: "isOpenControlled", actions: ["invokeOnOpen"] },
                    { target: "open", actions: ["invokeOnOpen"] },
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
        },
        actions: {
            invokeOnOpen({ prop }) {
                prop("onOpenChange")?.({ open: true });
            },
            invokeOnClose({ prop }) {
                prop("onOpenChange")?.({ open: false });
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
