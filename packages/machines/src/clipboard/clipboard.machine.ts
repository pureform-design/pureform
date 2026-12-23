// Pure, platform-agnostic clipboard state machine on @pureform/fsm-core.
// Zero DOM globals, zero Zag imports.

import { createMachine } from "@pureform/fsm-core";

import type { ClipboardSchema } from "./clipboard.types";

const asError = (cause: unknown): Error =>
    cause instanceof Error ? cause : new Error(String(cause));

export const machine = createMachine<ClipboardSchema>({
    id: "clipboard",

    props({ props: raw }) {
        return {
            ...raw,
            id: raw.id ?? "clipboard",
            defaultValue: raw.defaultValue ?? "",
            timeout: raw.timeout ?? 3000,
        };
    },

    initialState() {
        return "idle";
    },

    context({ prop, bindable }) {
        return {
            value: bindable<string>(() => ({
                defaultValue: prop("defaultValue"),
                value: prop("value"),
                onChange(value) {
                    prop("onValueChange")?.({ value });
                },
            })),
        };
    },

    refs() {
        return {
            active: false,
            copyGeneration: 0,
        };
    },

    effects: ["trackLifecycle"],

    on: {
        "VALUE.SET": {
            actions: [
                ({ event, context }) => {
                    if (event.type !== "VALUE.SET") return;
                    context.set("value", event.value);
                },
            ],
        },

        COPY: {
            actions: ["performCopy"],
        },

        "COPY.WRITTEN": {
            target: "copied",
            reenter: true,
            actions: ["notifyCopied"],
        },

        "COPY.FAILED": {
            actions: ["notifyError"],
        },
    },

    states: {
        idle: {},

        copied: {
            effects: ["trackTimeout"],
            on: {
                TIMEOUT: {
                    target: "idle",
                    actions: ["notifyIdle"],
                },
            },
        },
    },

    implementations: {
        effects: {
            trackLifecycle({ refs }) {
                refs.set("active", true);
                return () => {
                    refs.set("active", false);
                    refs.set("copyGeneration", refs.get("copyGeneration") + 1);
                };
            },

            trackTimeout({ prop, host, send }) {
                const ms = prop("timeout");
                if (host.timer) {
                    return host.timer.setTimeout(() => {
                        send({ type: "TIMEOUT" });
                    }, ms);
                }
                const handle = setTimeout(() => {
                    send({ type: "TIMEOUT" });
                }, ms);
                return () => {
                    clearTimeout(handle);
                };
            },
        },

        actions: {
            performCopy({ prop, context, refs, send }) {
                const writer = prop("copy");
                if (!writer) return;
                const value = context.get("value");
                const generation = refs.get("copyGeneration") + 1;
                refs.set("copyGeneration", generation);
                let result: void | Promise<void>;
                try {
                    result = writer(value);
                } catch (cause) {
                    send({
                        type: "COPY.FAILED",
                        value,
                        error: asError(cause),
                    });
                    return;
                }
                if (
                    result !== null &&
                    typeof result === "object" &&
                    typeof result.then === "function"
                ) {
                    void result.then(
                        () => {
                            if (
                                !refs.get("active") ||
                                refs.get("copyGeneration") !== generation
                            ) {
                                return;
                            }
                            send({ type: "COPY.WRITTEN" });
                        },
                        (cause: unknown) => {
                            if (
                                !refs.get("active") ||
                                refs.get("copyGeneration") !== generation
                            ) {
                                return;
                            }
                            send({
                                type: "COPY.FAILED",
                                value,
                                error: asError(cause),
                            });
                        },
                    );
                } else {
                    send({ type: "COPY.WRITTEN" });
                }
            },

            notifyCopied({ prop }) {
                prop("onStatusChange")?.({ copied: true });
            },

            notifyIdle({ prop }) {
                prop("onStatusChange")?.({ copied: false });
            },

            notifyError({ event, prop }) {
                if (event.type !== "COPY.FAILED") return;
                prop("onCopyError")?.({
                    value: event.value,
                    error: event.error,
                });
            },
        },
    },
});
