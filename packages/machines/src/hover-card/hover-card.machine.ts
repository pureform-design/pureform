import { createMachine } from "@pureform/fsm-core";
import type { Placement } from "@pureform/fsm-host";

import type { HoverCardMachine, HoverCardSchema } from "./hover-card.types";

export const machine: HoverCardMachine = createMachine<HoverCardSchema>({
    id: "hover-card",

    props({ props }) {
        return {
            ...props,
            id: props.id ?? "hover-card",
            dir: props.dir ?? "ltr",
            defaultOpen: props.defaultOpen ?? false,
            openDelay: props.openDelay ?? 600,
            closeDelay: props.closeDelay ?? 300,
            disabled: props.disabled ?? false,
            closeOnEscape: props.closeOnEscape ?? true,
            closeOnInteractOutside: props.closeOnInteractOutside ?? true,
            positioning: {
                placement: "bottom",
                ...props.positioning,
            },
        };
    },

    initialState({ prop }) {
        return (prop("open") ?? prop("defaultOpen")) && !prop("disabled")
            ? "open"
            : "closed";
    },

    context({ bindable, prop }) {
        return {
            currentPlacement: bindable<Placement>(() => ({
                defaultValue: prop("positioning").placement ?? "bottom",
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

    on: {
        "TRIGGER_VALUE.SET": {
            actions: ["setTriggerValue"],
        },
        "POSITIONING.SET": {
            actions: ["setCurrentPlacement"],
        },
    },

    watch({ track, action, prop }) {
        track(
            () => [prop("open")],
            () => {
                action(["toggleVisibility"]);
            },
        );
        track(
            () => [prop("disabled")],
            () => {
                action(["closeIfDisabled"]);
            },
        );
    },

    states: {
        closed: {
            on: {
                OPEN: [
                    {
                        guard: ({ prop }) =>
                            !prop("disabled") && prop("open") !== undefined,
                        actions: ["setTriggerValue", "invokeOnOpen"],
                    },
                    {
                        guard: "isNotDisabled",
                        target: "open",
                        actions: ["setTriggerValue", "invokeOnOpen"],
                    },
                ],
                FOCUS: [
                    {
                        guard: ({ prop }) =>
                            !prop("disabled") && prop("open") !== undefined,
                        actions: ["setTriggerValue", "invokeOnOpen"],
                    },
                    {
                        guard: "isNotDisabled",
                        target: "open",
                        actions: ["setTriggerValue", "invokeOnOpen"],
                    },
                ],
                POINTER_ENTER: [
                    {
                        guard: ({ prop }) =>
                            !prop("disabled") &&
                            prop("openDelay") <= 0 &&
                            prop("open") !== undefined,
                        actions: ["setTriggerValue", "invokeOnOpen"],
                    },
                    {
                        guard: ({ prop }) =>
                            !prop("disabled") && prop("openDelay") <= 0,
                        target: "open",
                        actions: ["setTriggerValue", "invokeOnOpen"],
                    },
                    {
                        guard: "isNotDisabled",
                        target: "opening",
                        actions: ["setTriggerValue"],
                    },
                ],
                "CONTROLLED.OPEN": {
                    guard: "isNotDisabled",
                    target: "open",
                },
            },
        },
        opening: {
            effects: ["waitForOpenDelay"],
            on: {
                "TIMER.OPEN": [
                    { guard: "isOpenControlled", actions: ["invokeOnOpen"] },
                    { target: "open", actions: ["invokeOnOpen"] },
                ],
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
                FOCUS: [
                    {
                        guard: "isOpenControlled",
                        actions: ["setTriggerValue", "invokeOnOpen"],
                    },
                    {
                        target: "open",
                        actions: ["setTriggerValue", "invokeOnOpen"],
                    },
                ],
                POINTER_ENTER: {
                    actions: ["setTriggerValue"],
                },
                POINTER_LEAVE: { target: "closed" },
                BLUR: { target: "closed" },
                ESCAPE: { guard: "closeOnEscape", target: "closed" },
                CLOSE: { target: "closed" },
                "CONTROLLED.OPEN": { target: "open" },
                "CONTROLLED.CLOSE": { target: "closed" },
            },
        },
        open: {
            tags: ["open"],
            on: {
                POINTER_ENTER: { actions: ["setTriggerValue"] },
                FOCUS: { actions: ["setTriggerValue"] },
                POINTER_LEAVE: [
                    {
                        guard: ({ prop }) =>
                            prop("closeDelay") <= 0 &&
                            prop("open") !== undefined,
                        actions: ["invokeOnClose"],
                    },
                    {
                        guard: "noCloseDelay",
                        target: "closed",
                        actions: ["invokeOnClose"],
                    },
                    { target: "closing" },
                ],
                "CONTENT.POINTER_LEAVE": [
                    {
                        guard: ({ prop }) =>
                            prop("closeDelay") <= 0 &&
                            prop("open") !== undefined,
                        actions: ["invokeOnClose"],
                    },
                    {
                        guard: "noCloseDelay",
                        target: "closed",
                        actions: ["invokeOnClose"],
                    },
                    { target: "closing" },
                ],
                BLUR: [
                    { guard: "isOpenControlled", actions: ["invokeOnClose"] },
                    { target: "closed", actions: ["invokeOnClose"] },
                ],
                ESCAPE: [
                    {
                        guard: ({ prop }) =>
                            prop("closeOnEscape") && prop("open") !== undefined,
                        actions: ["invokeOnClose"],
                    },
                    {
                        guard: "closeOnEscape",
                        target: "closed",
                        actions: ["invokeOnClose"],
                    },
                ],
                CLOSE: [
                    { guard: "isOpenControlled", actions: ["invokeOnClose"] },
                    { target: "closed", actions: ["invokeOnClose"] },
                ],
                "CONTROLLED.CLOSE": { target: "closed" },
                "POSITIONING.SET": { actions: ["setCurrentPlacement"] },
            },
        },
        closing: {
            tags: ["open"],
            effects: ["waitForCloseDelay"],
            on: {
                POINTER_ENTER: {
                    target: "open",
                    actions: ["setTriggerValue"],
                },
                FOCUS: {
                    target: "open",
                    actions: ["setTriggerValue"],
                },
                "CONTENT.POINTER_ENTER": {
                    target: "open",
                },
                "CONTENT.FOCUS": {
                    target: "open",
                },
                OPEN: { target: "open", actions: ["setTriggerValue"] },
                "TIMER.CLOSE": [
                    { guard: "isOpenControlled", actions: ["invokeOnClose"] },
                    { target: "closed", actions: ["invokeOnClose"] },
                ],
                BLUR: [
                    { guard: "isOpenControlled", actions: ["invokeOnClose"] },
                    { target: "closed", actions: ["invokeOnClose"] },
                ],
                ESCAPE: [
                    {
                        guard: ({ prop }) =>
                            prop("closeOnEscape") && prop("open") !== undefined,
                        actions: ["invokeOnClose"],
                    },
                    {
                        guard: "closeOnEscape",
                        target: "closed",
                        actions: ["invokeOnClose"],
                    },
                ],
                CLOSE: [
                    { guard: "isOpenControlled", actions: ["invokeOnClose"] },
                    { target: "closed", actions: ["invokeOnClose"] },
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
            isNotDisabled({ prop }) {
                return !prop("disabled");
            },
            noOpenDelay({ prop }) {
                return prop("openDelay") <= 0;
            },
            noCloseDelay({ prop }) {
                return prop("closeDelay") <= 0;
            },
            closeOnEscape({ prop }) {
                return prop("closeOnEscape");
            },
        },
        effects: {
            waitForOpenDelay({ prop, send, host }) {
                const delay = prop("openDelay");
                if (delay <= 0) {
                    send({ type: "TIMER.OPEN" });
                    return;
                }
                if (host.timer) {
                    return host.timer.setTimeout(
                        () => send({ type: "TIMER.OPEN" }),
                        delay,
                    );
                }
                const handle = setTimeout(
                    () => send({ type: "TIMER.OPEN" }),
                    delay,
                );
                return () => clearTimeout(handle);
            },
            waitForCloseDelay({ prop, send, host }) {
                const delay = prop("closeDelay");
                if (delay <= 0) {
                    send({ type: "TIMER.CLOSE" });
                    return;
                }
                if (host.timer) {
                    return host.timer.setTimeout(
                        () => send({ type: "TIMER.CLOSE" }),
                        delay,
                    );
                }
                const handle = setTimeout(
                    () => send({ type: "TIMER.CLOSE" }),
                    delay,
                );
                return () => clearTimeout(handle);
            },
        },
        actions: {
            invokeOnOpen({ prop }) {
                prop("onOpenChange")?.({ open: true });
            },
            invokeOnClose({ prop }) {
                prop("onOpenChange")?.({ open: false });
            },
            setCurrentPlacement({ context, event }) {
                if (event.type === "POSITIONING.SET") {
                    context.set("currentPlacement", event.placement);
                }
            },
            setTriggerValue({ context, event }) {
                if (
                    event.type === "TRIGGER_VALUE.SET" ||
                    ((event.type === "OPEN" ||
                        event.type === "POINTER_ENTER" ||
                        event.type === "FOCUS") &&
                        event.value !== undefined)
                ) {
                    context.set("triggerValue", event.value ?? null);
                }
            },
            toggleVisibility({ prop, state, send }) {
                const controlled = prop("open");
                if (controlled === undefined) return;
                const isOpen = state.hasTag("open");
                if (controlled && !isOpen) {
                    send({ type: "CONTROLLED.OPEN" });
                } else if (!controlled && isOpen) {
                    send({ type: "CONTROLLED.CLOSE" });
                }
            },
            closeIfDisabled({ prop, state, send }) {
                if (prop("disabled") && !state.matches("closed")) {
                    send({ type: "CLOSE" });
                }
            },
        },
    },
});
