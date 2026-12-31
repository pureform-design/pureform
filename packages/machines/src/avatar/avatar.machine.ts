// Pure, platform-agnostic avatar image-loading state machine on @pureform/fsm-core.
// Zero DOM globals, zero Zag imports.

import { createMachine } from "@pureform/fsm-core";

import type { AvatarSchema } from "./avatar.types";

export const machine = createMachine<AvatarSchema>({
    id: "avatar",

    props({ props: raw }) {
        return {
            ...raw,
            id: raw.id ?? "avatar",
        };
    },

    initialState() {
        return "loading";
    },

    context({ bindable }) {
        return {
            src: bindable<string | undefined>(() => ({
                defaultValue: undefined,
            })),
        };
    },

    states: {
        loading: {
            on: {
                "IMG.LOADED": {
                    target: "loaded",
                    actions: [
                        ({ prop }) => {
                            prop("onStatusChange")?.({ status: "loaded" });
                        },
                    ],
                },
                "IMG.ERROR": {
                    target: "error",
                    actions: [
                        ({ prop }) => {
                            prop("onStatusChange")?.({ status: "error" });
                        },
                    ],
                },
                "SRC.SET": {
                    target: "loading",
                    actions: [
                        ({ event, context }) => {
                            if (event.type !== "SRC.SET") return;
                            context.set("src", event.src);
                        },
                    ],
                },
            },
        },

        loaded: {
            on: {
                "IMG.ERROR": {
                    target: "error",
                    actions: [
                        ({ prop }) => {
                            prop("onStatusChange")?.({ status: "error" });
                        },
                    ],
                },
                "SRC.CHANGE": {
                    target: "loading",
                },
                "SRC.SET": {
                    target: "loading",
                    actions: [
                        ({ event, context }) => {
                            if (event.type !== "SRC.SET") return;
                            context.set("src", event.src);
                        },
                    ],
                },
            },
        },

        error: {
            on: {
                "IMG.LOADED": {
                    target: "loaded",
                    actions: [
                        ({ prop }) => {
                            prop("onStatusChange")?.({ status: "loaded" });
                        },
                    ],
                },
                "SRC.CHANGE": {
                    target: "loading",
                },
                "SRC.SET": {
                    target: "loading",
                    actions: [
                        ({ event, context }) => {
                            if (event.type !== "SRC.SET") return;
                            context.set("src", event.src);
                        },
                    ],
                },
            },
        },
    },
});
