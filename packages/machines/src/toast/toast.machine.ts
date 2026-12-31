import { createMachine } from "@pureform/fsm-core";

import type {
    ToastGroupMachine,
    ToastGroupSchema,
    ToastItemMachine,
    ToastItemSchema,
} from "./toast.types";

export const groupMachine: ToastGroupMachine = createMachine<ToastGroupSchema>({
    props({ props }) {
        return {
            ...props,
            id: props.id ?? "",
            store: props.store!,
            dir: props.dir ?? "ltr",
            hotkey: props.hotkey ?? ["altKey", "KeyT"],
        };
    },

    initialState() {
        return "idle";
    },

    refs() {
        return {
            pauseOwner: Symbol("toast-group-pause"),
            visibilityOwner: Symbol("toast-visibility-pause"),
        };
    },

    context({ prop, bindable }) {
        return {
            toasts: bindable(() => ({
                defaultValue: prop("store").getVisibleToasts(),
            })),
            expanded: bindable(() => ({
                defaultValue: false,
            })),
            pointerInside: bindable(() => ({
                defaultValue: false,
            })),
            focusInside: bindable(() => ({
                defaultValue: false,
            })),
            version: bindable(() => ({
                defaultValue: 0,
            })),
        };
    },

    computed: {
        count({ context }) {
            return context.get("toasts").length;
        },
        placement({ prop }) {
            return prop("placement") ?? prop("store").attrs.placement;
        },
        overlap({ prop }) {
            return prop("store").attrs.overlap;
        },
        gap({ prop }) {
            return prop("store").attrs.gap;
        },
    },

    effects: ["subscribeToStore"],

    on: {
        "STORE.SYNC": {
            actions: ["syncFromStore"],
        },
        DISMISS: {
            actions: ["dismissOne"],
        },
        DISMISS_ALL: {
            actions: ["dismissAll"],
        },
        PAUSE_ALL: {
            actions: ["pauseAll"],
        },
        RESUME_ALL: {
            actions: ["resumeAll"],
        },
    },

    states: {
        idle: {
            on: {
                "GROUP.POINTER_ENTER": {
                    target: "expanded",
                    actions: ["setPointerInside", "setExpanded", "pauseAll"],
                },
                "GROUP.FOCUS": {
                    target: "expanded",
                    actions: ["setFocusInside", "setExpanded", "pauseAll"],
                },
                EXPAND: {
                    target: "expanded",
                    actions: ["setExpanded", "pauseAll"],
                },
            },
        },
        expanded: {
            on: {
                "GROUP.POINTER_ENTER": {
                    actions: ["setPointerInside"],
                },
                "GROUP.FOCUS": {
                    actions: ["setFocusInside"],
                },
                COLLAPSE: {
                    target: "idle",
                    actions: [
                        "clearPointerInside",
                        "clearFocusInside",
                        "clearExpanded",
                        "resumeAll",
                    ],
                },
                "GROUP.POINTER_LEAVE": [
                    {
                        guard: "isFocusInside",
                        actions: ["clearPointerInside"],
                    },
                    {
                        target: "idle",
                        actions: [
                            "clearPointerInside",
                            "clearExpanded",
                            "resumeAll",
                        ],
                    },
                ],
                "GROUP.BLUR": [
                    {
                        guard: "isPointerInside",
                        actions: ["clearFocusInside"],
                    },
                    {
                        target: "idle",
                        actions: [
                            "clearFocusInside",
                            "clearExpanded",
                            "resumeAll",
                        ],
                    },
                ],
            },
        },
    },

    implementations: {
        guards: {
            isPointerInside({ context }) {
                return context.get("pointerInside");
            },
            isFocusInside({ context }) {
                return context.get("focusInside");
            },
        },
        effects: {
            subscribeToStore({ prop, refs, send }) {
                const store = prop("store");
                const pauseOwner = refs.get("pauseOwner");
                const visibilityOwner = refs.get("visibilityOwner");
                const unsubscribe = store.subscribe(() => {
                    send({ type: "STORE.SYNC" });
                });
                send({ type: "STORE.SYNC" });

                let removeVisibilityListener: (() => void) | undefined;
                const doc = (
                    globalThis as {
                        document?: {
                            readonly visibilityState?: string;
                            addEventListener(
                                type: string,
                                listener: () => void,
                            ): void;
                            removeEventListener(
                                type: string,
                                listener: () => void,
                            ): void;
                        };
                    }
                ).document;
                if (store.attrs.pauseOnPageIdle && doc) {
                    const syncVisibility = () => {
                        if (doc.visibilityState === "hidden") {
                            store.acquirePause(visibilityOwner);
                        } else {
                            store.releasePause(visibilityOwner);
                        }
                    };
                    syncVisibility();
                    doc.addEventListener("visibilitychange", syncVisibility);
                    removeVisibilityListener = () => {
                        doc.removeEventListener(
                            "visibilitychange",
                            syncVisibility,
                        );
                    };
                }

                return () => {
                    unsubscribe();
                    removeVisibilityListener?.();
                    store.releasePause(pauseOwner);
                    store.releasePause(visibilityOwner);
                };
            },
        },
        actions: {
            syncFromStore({ context, prop }) {
                context.set("toasts", prop("store").getVisibleToasts());
                context.set("version", context.get("version") + 1);
            },
            setPointerInside({ context }) {
                context.set("pointerInside", true);
            },
            clearPointerInside({ context }) {
                context.set("pointerInside", false);
            },
            setFocusInside({ context }) {
                context.set("focusInside", true);
            },
            clearFocusInside({ context }) {
                context.set("focusInside", false);
            },
            setExpanded({ context }) {
                context.set("expanded", true);
            },
            clearExpanded({ context }) {
                context.set("expanded", false);
            },
            dismissOne({ event, prop }) {
                if (event.type !== "DISMISS") return;
                prop("store").dismiss(event.id);
            },
            dismissAll({ prop }) {
                prop("store").dismiss();
            },
            pauseAll({ prop, refs }) {
                prop("store").acquirePause(refs.get("pauseOwner"));
            },
            resumeAll({ prop, refs }) {
                prop("store").releasePause(refs.get("pauseOwner"));
            },
        },
    },
});

function isInfiniteDuration(duration: number, type: string): boolean {
    return type === "loading" || !Number.isFinite(duration);
}

export const machine: ToastItemMachine = createMachine<ToastItemSchema>({
    props({ props }) {
        return {
            ...props,
            id: props.id ?? "",
            type: props.type ?? "info",
            duration: props.duration ?? 5000,
            removeDelay: props.removeDelay ?? 200,
            closable: props.closable ?? true,
            priority: props.priority ?? 5,
            createdAt: props.createdAt ?? Date.now(),
            index: props.index ?? 0,
            parent: props.parent!,
            dir: props.dir ?? "ltr",
        };
    },

    initialState({ prop }) {
        if (prop("dismissing")) return "dismissing";
        if (isInfiniteDuration(prop("duration"), prop("type"))) {
            return "visible:persist";
        }
        return prop("paused") ? "visible:paused" : "visible";
    },

    context({ prop, bindable }) {
        return {
            remaining: bindable(() => ({
                defaultValue: prop("duration"),
            })),
            createdAt: bindable(() => ({
                defaultValue: Date.now(),
            })),
            mounted: bindable(() => ({
                defaultValue: false,
            })),
        };
    },

    computed: {
        frontmost({ prop }) {
            return prop("index") === 0;
        },
        stacked({ prop }) {
            const parent = prop("parent");
            return (
                parent.computed("overlap") && !parent.context.get("expanded")
            );
        },
        height({ prop }) {
            const parent = prop("parent");
            // Read version so height-only store updates invalidate reactive memos.
            void parent.context.get("version");
            return parent.prop("store").getHeight(prop("id"));
        },
        offset({ prop }) {
            const parent = prop("parent");
            void parent.context.get("version");
            const store = parent.prop("store");
            const toasts = parent.context.get("toasts");
            const index = prop("index");
            const gap = parent.computed("gap");
            let total = 0;
            for (let i = 0; i < index && i < toasts.length; i++) {
                total += store.getHeight(toasts[i]!.id) + gap;
            }
            return total;
        },
        zIndex({ prop }) {
            const count = prop("parent").computed("count");
            return Math.max(1, count - prop("index"));
        },
        placement({ prop }) {
            return prop("parent").computed("placement");
        },
    },

    watch({ prop, send, state, track }) {
        track(
            () => [prop("dismissing")],
            () => {
                if (prop("dismissing") && !state.matches("dismissing")) {
                    send({ type: "DISMISS" });
                }
            },
        );
        track(
            () => [prop("paused")],
            () => {
                if (prop("paused") && state.matches("visible")) {
                    send({ type: "PAUSE" });
                } else if (!prop("paused") && state.matches("visible:paused")) {
                    send({ type: "RESUME" });
                }
            },
        );
        track(
            () => [prop("duration"), prop("type")],
            () => {
                send({ type: "UPDATE_DURATION", duration: prop("duration") });
            },
        );
    },

    on: {
        MOUNT: {
            actions: ["setMounted"],
        },
    },

    states: {
        visible: {
            effects: ["waitForDuration"],
            on: {
                PAUSE: {
                    target: "visible:paused",
                    actions: ["recordRemaining"],
                },
                DISMISS: {
                    target: "dismissing",
                    actions: ["markDismissing"],
                },
                UPDATE_DURATION: [
                    {
                        guard: "isInfinite",
                        target: "visible:persist",
                    },
                    {
                        target: "visible",
                        reenter: true,
                        actions: ["resetDuration"],
                    },
                ],
            },
        },

        "visible:paused": {
            on: {
                RESUME: {
                    target: "visible",
                    actions: ["stampNow"],
                },
                DISMISS: {
                    target: "dismissing",
                    actions: ["markDismissing"],
                },
                UPDATE_DURATION: [
                    {
                        guard: "isInfinite",
                        target: "visible:persist",
                    },
                    {
                        actions: ["resetDuration"],
                    },
                ],
            },
        },

        "visible:persist": {
            on: {
                DISMISS: {
                    target: "dismissing",
                    actions: ["markDismissing"],
                },
                UPDATE_DURATION: [
                    {
                        guard: "isFiniteAndPaused",
                        target: "visible:paused",
                        actions: ["resetDuration"],
                    },
                    {
                        guard: "isFinite",
                        target: "visible",
                        actions: ["resetDuration"],
                    },
                ],
            },
        },

        dismissing: {
            effects: ["waitForRemoveDelay"],
            on: {
                REMOVE: {
                    target: "unmounted",
                    actions: ["removeFromStore"],
                },
            },
        },

        unmounted: {},
    },

    implementations: {
        guards: {
            isInfinite({ prop }) {
                return isInfiniteDuration(prop("duration"), prop("type"));
            },
            isFinite({ prop }) {
                return !isInfiniteDuration(prop("duration"), prop("type"));
            },
            isFiniteAndPaused({ prop }) {
                return (
                    !isInfiniteDuration(prop("duration"), prop("type")) &&
                    Boolean(prop("paused"))
                );
            },
        },

        effects: {
            waitForDuration({ context, send }) {
                const remaining = context.get("remaining");
                if (!Number.isFinite(remaining)) return;
                const delay = Math.max(0, remaining);
                const timer = setTimeout(() => {
                    send({ type: "DISMISS" });
                }, delay);
                return () => clearTimeout(timer);
            },
            waitForRemoveDelay({ prop, send }) {
                const delay = Math.max(0, prop("removeDelay"));
                const timer = setTimeout(() => {
                    send({ type: "REMOVE" });
                }, delay);
                return () => clearTimeout(timer);
            },
        },

        actions: {
            setMounted({ context }) {
                context.set("mounted", true);
            },
            recordRemaining({ context }) {
                const elapsed = Date.now() - context.get("createdAt");
                const next = Math.max(0, context.get("remaining") - elapsed);
                context.set("remaining", next);
            },
            stampNow({ context }) {
                context.set("createdAt", Date.now());
            },
            resetDuration({ context, prop }) {
                context.set("remaining", prop("duration"));
                context.set("createdAt", Date.now());
            },
            markDismissing({ prop }) {
                prop("parent").prop("store").dismiss(prop("id"));
            },
            removeFromStore({ prop }) {
                prop("parent").prop("store").remove(prop("id"));
            },
        },
    },
});
