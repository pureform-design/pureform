import { createMachine } from "@pureform/fsm-core";

import type { SkeletonSchema } from "./skeleton.types";

/** Pure headless skeleton state machine (zero DOM, zero Zag). */
export const machine = createMachine<SkeletonSchema>({
    id: "skeleton",

    props({ props }) {
        return {
            id: props.id ?? "skeleton",
            defaultLoading: true,
            ...props,
        };
    },

    initialState({ prop }) {
        return (prop("loading") ?? prop("defaultLoading"))
            ? "loading"
            : "loaded";
    },

    context({ prop, bindable }) {
        return {
            loading: bindable<boolean>(() => ({
                defaultValue: prop("defaultLoading"),
                value: prop("loading"),
                onChange(loading) {
                    prop("onLoadingChange")?.({ loading });
                },
            })),
        };
    },

    watch({ track, context, send }) {
        track(
            () => [context.get("loading")],
            () => {
                send({
                    type: context.get("loading")
                        ? "LOADING.START"
                        : "LOADING.END",
                });
            },
        );
    },

    on: {
        "LOADING.SET": {
            actions: ["setLoading"],
        },
        "LOADING.TOGGLE": {
            actions: ["toggleLoading"],
        },
    },

    states: {
        loading: {
            on: {
                "LOADING.END": { target: "loaded" },
            },
        },
        loaded: {
            on: {
                "LOADING.START": { target: "loading" },
            },
        },
    },

    implementations: {
        actions: {
            setLoading({ context, event }) {
                if (event.type === "LOADING.SET") {
                    context.set("loading", event.loading);
                }
            },
            toggleLoading({ context }) {
                context.set("loading", (loading) => !loading);
            },
        },
    },
});
