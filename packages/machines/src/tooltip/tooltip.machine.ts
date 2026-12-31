import { createMachine } from "@pureform/fsm-core";
import type { Placement } from "@pureform/fsm-host";

import type { TooltipMachine, TooltipSchema } from "./tooltip.types";

type StoreListener = (activeId: string | null) => void;

const store = {
    activeId: null as string | null,
    listeners: new Set<StoreListener>(),
    setActive(id: string) {
        if (this.activeId === id) return;
        this.activeId = id;
        for (const listener of this.listeners) {
            listener(id);
        }
    },
    clearActive(id: string) {
        if (this.activeId !== id) return;
        this.activeId = null;
        for (const listener of this.listeners) {
            listener(null);
        }
    },
    subscribe(listener: StoreListener): () => void {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    },
};

export function resetTooltipStore(): void {
    store.activeId = null;
    store.listeners.clear();
}

export const machine: TooltipMachine = createMachine<TooltipSchema>({
    id: "tooltip",

    props({ props }) {
        return {
            ...props,
            id: props.id ?? "tooltip",
            dir: props.dir ?? "ltr",
            defaultOpen: props.defaultOpen ?? false,
            openDelay: props.openDelay ?? 400,
            closeDelay: props.closeDelay ?? 150,
            disabled: props.disabled ?? false,
            interactive: props.interactive ?? false,
            closeOnEscape: props.closeOnEscape ?? true,
            closeOnClick: props.closeOnClick ?? true,
            closeOnPointerDown:
                props.closeOnPointerDown ?? props.closeOnClick ?? true,
            closeOnScroll: props.closeOnScroll ?? true,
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

    exit: ["clearGlobalActive"],

    states: {
        closed: {
            entry: ["clearGlobalActive"],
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
                            (prop("openDelay") <= 0 ||
                                (store.activeId !== null &&
                                    store.activeId !== prop("id"))) &&
                            prop("open") !== undefined,
                        actions: ["setTriggerValue", "invokeOnOpen"],
                    },
                    {
                        guard: ({ prop }) =>
                            !prop("disabled") &&
                            (prop("openDelay") <= 0 ||
                                (store.activeId !== null &&
                                    store.activeId !== prop("id"))),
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
                CLICK: { guard: "closeOnClick", target: "closed" },
                POINTER_DOWN: {
                    guard: "closeOnPointerDown",
                    target: "closed",
                },
                ESCAPE: { guard: "closeOnEscape", target: "closed" },
                SCROLL: { guard: "closeOnScroll", target: "closed" },
                CLOSE: { target: "closed" },
                "CONTROLLED.OPEN": { target: "open" },
                "CONTROLLED.CLOSE": { target: "closed" },
            },
        },
        open: {
            tags: ["open"],
            entry: ["setGlobalActive"],
            effects: ["subscribeGlobalStore"],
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
                            prop("interactive") &&
                            prop("closeDelay") <= 0 &&
                            prop("open") !== undefined,
                        actions: ["invokeOnClose"],
                    },
                    {
                        guard: ({ prop }) =>
                            prop("interactive") && prop("closeDelay") <= 0,
                        target: "closed",
                        actions: ["invokeOnClose"],
                    },
                    { guard: "isInteractive", target: "closing" },
                ],
                BLUR: [
                    { guard: "isOpenControlled", actions: ["invokeOnClose"] },
                    { target: "closed", actions: ["invokeOnClose"] },
                ],
                CLICK: [
                    {
                        guard: ({ prop }) =>
                            prop("closeOnClick") && prop("open") !== undefined,
                        actions: ["invokeOnClose"],
                    },
                    {
                        guard: "closeOnClick",
                        target: "closed",
                        actions: ["invokeOnClose"],
                    },
                ],
                POINTER_DOWN: [
                    {
                        guard: ({ prop }) =>
                            prop("closeOnPointerDown") &&
                            prop("open") !== undefined,
                        actions: ["invokeOnClose"],
                    },
                    {
                        guard: "closeOnPointerDown",
                        target: "closed",
                        actions: ["invokeOnClose"],
                    },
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
                SCROLL: [
                    {
                        guard: ({ prop }) =>
                            prop("closeOnScroll") && prop("open") !== undefined,
                        actions: ["invokeOnClose"],
                    },
                    {
                        guard: "closeOnScroll",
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
            effects: ["waitForCloseDelay", "subscribeGlobalStore"],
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
                    guard: "isInteractive",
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
                CLICK: [
                    {
                        guard: ({ prop }) =>
                            prop("closeOnClick") && prop("open") !== undefined,
                        actions: ["invokeOnClose"],
                    },
                    {
                        guard: "closeOnClick",
                        target: "closed",
                        actions: ["invokeOnClose"],
                    },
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
            closeOnClick({ prop }) {
                return prop("closeOnClick");
            },
            closeOnPointerDown({ prop }) {
                return prop("closeOnPointerDown");
            },
            closeOnEscape({ prop }) {
                return prop("closeOnEscape");
            },
            closeOnScroll({ prop }) {
                return prop("closeOnScroll");
            },
            isInteractive({ prop }) {
                return prop("interactive");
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
            subscribeGlobalStore({ prop, send }) {
                const myId = prop("id");
                return store.subscribe((activeId) => {
                    if (activeId !== null && activeId !== myId) {
                        send({ type: "CLOSE" });
                    }
                });
            },
        },
        actions: {
            invokeOnOpen({ prop }) {
                prop("onOpenChange")?.({ open: true });
            },
            invokeOnClose({ prop }) {
                prop("onOpenChange")?.({ open: false });
            },
            setGlobalActive({ prop }) {
                store.setActive(prop("id"));
            },
            clearGlobalActive({ prop }) {
                store.clearActive(prop("id"));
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
