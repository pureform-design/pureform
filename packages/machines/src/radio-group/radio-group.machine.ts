// Pure, platform-agnostic radio group state machine on @pureform/fsm-core.
// Zero DOM globals, zero Zag imports.

import { createMachine } from "@pureform/fsm-core";
import type { Params } from "@pureform/fsm-core";

import { allocatePressId } from "../interaction/emitter";
import type { RadioGroupSchema } from "./radio-group.types";

function itemSource(
    prop: Params<RadioGroupSchema>["prop"],
    value: string | null,
) {
    if (value === null) return undefined;
    return prop("itemInteractionSource")?.(value);
}

function endPress(
    kind: "release" | "cancel",
    params: Pick<
        Params<RadioGroupSchema>,
        "prop" | "context" | "refs" | "parts" | "host"
    >,
    target?: unknown,
): void {
    const id = params.refs.get("pressId");
    const value = params.refs.get("pressValue");
    const pointer = params.refs.get("pressPointer");
    params.context.set("activeValue", null);
    params.refs.set("pressSource", null);
    params.refs.set("pressValue", null);
    params.refs.set("pressTarget", undefined);
    if (id === null) return;
    params.refs.set("pressId", null);
    params.refs.set("pressPointer", null);
    const origin = target ?? params.parts.get("root");
    itemSource(params.prop, value)?.emit({ type: kind, id }, origin);
    if (pointer && pointer !== "virtual" && value !== null) {
        params.refs.get("clickTimerCleanup")?.();
        if (kind === "cancel") {
            params.refs.set("clickPendingValue", null);
            params.refs.set("clickTimerCleanup", null);
        } else if (params.host.timer) {
            const cleanup = params.host.timer.setTimeout(() => {
                params.refs.set("clickPendingValue", null);
                params.refs.set("clickTimerCleanup", null);
            }, 0);
            params.refs.set("clickTimerCleanup", cleanup);
        } else {
            const handle = setTimeout(() => {
                params.refs.set("clickPendingValue", null);
                params.refs.set("clickTimerCleanup", null);
            }, 0);
            params.refs.set("clickTimerCleanup", () => {
                clearTimeout(handle);
            });
        }
    }
}

function endAllInteractions(
    params: Pick<
        Params<RadioGroupSchema>,
        "prop" | "context" | "refs" | "parts" | "host"
    >,
    target?: unknown,
): void {
    const origin = target ?? params.parts.get("root");
    endPress("cancel", params, origin);
    const hovered = params.refs.get("hoveredValue");
    if (hovered !== null) {
        params.refs.set("hoveredValue", null);
        params.context.set("hoveredValue", null);
        itemSource(params.prop, hovered)?.emit({ type: "hoverExit" }, origin);
    }
    const focused = params.refs.get("focusedValue");
    if (focused !== null) {
        params.refs.set("focusedValue", null);
        params.refs.set("focusedVisible", undefined);
        params.context.set("focusedValue", null);
        params.context.set("focusVisibleValue", null);
        itemSource(params.prop, focused)?.emit({ type: "blur" }, origin);
    }
    params.refs.get("clickTimerCleanup")?.();
    params.refs.set("clickTimerCleanup", null);
    params.refs.set("clickPendingValue", null);
}

export const machine = createMachine<RadioGroupSchema>({
    id: "radio-group",

    props({ props: raw }) {
        return {
            ...raw,
            id: raw.id ?? "radio-group",
            defaultValue: raw.defaultValue ?? null,
            orientation: raw.orientation ?? "vertical",
        };
    },

    initialState() {
        return "idle";
    },

    context({ prop, bindable }) {
        return {
            value: bindable<string | null>(() => ({
                defaultValue: prop("defaultValue"),
                value: prop("value"),
                onChange(value) {
                    prop("onValueChange")?.({ value });
                },
            })),
            focusedValue: bindable<string | null>(() => ({
                defaultValue: null,
            })),
            focusVisibleValue: bindable<string | null>(() => ({
                defaultValue: null,
            })),
            hoveredValue: bindable<string | null>(() => ({
                defaultValue: null,
            })),
            activeValue: bindable<string | null>(() => ({
                defaultValue: null,
            })),
            fieldsetDisabled: bindable<boolean>(() => ({
                defaultValue: false,
            })),
        };
    },

    refs() {
        return {
            pressSource: null,
            pressValue: null,
            pressTarget: undefined,
            pressId: null,
            pressPointer: null,
            hoveredValue: null,
            focusedValue: null,
            focusedVisible: undefined,
            clickPendingValue: null,
            clickTimerCleanup: null,
        };
    },

    computed: {
        disabled: ({ prop, context }) =>
            Boolean(prop("disabled")) || context.get("fieldsetDisabled"),
        interactive: ({ prop, computed }) =>
            !computed("disabled") && !prop("readOnly"),
    },

    watch({ track, prop, context, computed, refs, parts, host, send }) {
        track(
            () => [prop("disabled"), context.get("fieldsetDisabled")],
            () => {
                if (!computed("disabled")) return;
                send({ type: "ITEM.PRESS.CANCEL" });
                endAllInteractions({ prop, context, refs, parts, host });
            },
        );
    },

    effects: ["trackFormControl", "cleanupInteractions"],

    on: {
        SET_VALUE: {
            guard: ({ event, computed }) =>
                event.type === "SET_VALUE" &&
                (computed("interactive") || Boolean(event.isTrusted)),
            actions: [
                ({ event, context }) => {
                    if (event.type !== "SET_VALUE") return;
                    context.set("value", event.value);
                },
            ],
        },

        "ITEM.HOVER.ENTER": {
            guard: ({ event, computed }) =>
                event.type === "ITEM.HOVER.ENTER" &&
                !computed("disabled") &&
                !event.disabled,
            actions: [
                ({ event, prop, context, refs, parts }) => {
                    if (event.type !== "ITEM.HOVER.ENTER") return;
                    const prev = refs.get("hoveredValue");
                    if (prev === event.value) return;
                    if (prev !== null) {
                        itemSource(prop, prev)?.emit(
                            { type: "hoverExit" },
                            parts.get("root"),
                        );
                    }
                    refs.set("hoveredValue", event.value);
                    context.set("hoveredValue", event.value);
                    itemSource(prop, event.value)?.emit(
                        { type: "hoverEnter" },
                        event.target ?? parts.get("root"),
                    );
                },
            ],
        },

        "ITEM.HOVER.EXIT": {
            actions: [
                ({ event, prop, context, refs, parts }) => {
                    if (event.type !== "ITEM.HOVER.EXIT") return;
                    if (refs.get("hoveredValue") !== event.value) return;
                    refs.set("hoveredValue", null);
                    context.set("hoveredValue", null);
                    itemSource(prop, event.value)?.emit(
                        { type: "hoverExit" },
                        event.target ?? parts.get("root"),
                    );
                },
            ],
        },

        "ITEM.FOCUS": {
            guard: ({ event, computed }) =>
                event.type === "ITEM.FOCUS" &&
                !computed("disabled") &&
                !event.disabled,
            actions: [
                ({ event, prop, context, refs, parts }) => {
                    if (event.type !== "ITEM.FOCUS") return;
                    const prev = refs.get("focusedValue");
                    if (prev !== null && prev !== event.value) {
                        itemSource(prop, prev)?.emit(
                            { type: "blur" },
                            parts.get("root"),
                        );
                    }
                    context.set("focusedValue", event.value);
                    context.set(
                        "focusVisibleValue",
                        event.visible ? event.value : null,
                    );
                    if (
                        prev === event.value &&
                        refs.get("focusedVisible") === event.visible
                    ) {
                        return;
                    }
                    refs.set("focusedValue", event.value);
                    refs.set("focusedVisible", event.visible);
                    itemSource(prop, event.value)?.emit(
                        { type: "focus", visible: event.visible },
                        event.target ?? parts.get("root"),
                    );
                },
            ],
        },

        "ITEM.BLUR": {
            actions: [
                ({ event, prop, context, refs, parts }) => {
                    if (event.type !== "ITEM.BLUR") return;
                    if (context.get("focusedValue") === event.value) {
                        context.set("focusedValue", null);
                        context.set("focusVisibleValue", null);
                    }
                    if (refs.get("focusedValue") !== event.value) return;
                    refs.set("focusedValue", null);
                    refs.set("focusedVisible", undefined);
                    itemSource(prop, event.value)?.emit(
                        { type: "blur" },
                        event.target ?? parts.get("root"),
                    );
                },
            ],
        },

        "ITEM.CLICK": {
            guard: ({ event, computed }) =>
                event.type === "ITEM.CLICK" &&
                !computed("disabled") &&
                !event.disabled,
            actions: [
                ({ event, prop, refs, parts }) => {
                    if (event.type !== "ITEM.CLICK") return;
                    if (
                        refs.get("clickPendingValue") !== event.value &&
                        refs.get("pressId") === null
                    ) {
                        const id = allocatePressId();
                        const source = itemSource(prop, event.value);
                        const origin = event.target ?? parts.get("root");
                        source?.emit(
                            {
                                type: "press",
                                id,
                                origin: "center",
                                pointer: "virtual",
                            },
                            origin,
                        );
                        source?.emit({ type: "release", id }, origin);
                    }
                    if (refs.get("clickPendingValue") === event.value) {
                        refs.set("clickPendingValue", null);
                    }
                },
            ],
        },

        "ITEM.DISABLE": {
            actions: ["endItemInteractions"],
        },
    },

    states: {
        idle: {
            on: {
                "ITEM.PRESS.START": {
                    guard: ({ event, computed }) =>
                        event.type === "ITEM.PRESS.START" &&
                        !computed("disabled") &&
                        !event.disabled,
                    target: "pressed",
                    actions: ["startPress"],
                },
            },
        },

        pressed: {
            effects: ["trackPointerRelease"],
            on: {
                "ITEM.PRESS.END": {
                    guard: ({ event, refs }) =>
                        event.type === "ITEM.PRESS.END" &&
                        (!event.source ||
                            refs.get("pressSource") === event.source),
                    target: "idle",
                    actions: ["releasePress"],
                },
                "ITEM.PRESS.CANCEL": {
                    target: "idle",
                    actions: ["cancelPress"],
                },
                "ITEM.DISABLE": {
                    guard: ({ event, refs }) =>
                        event.type === "ITEM.DISABLE" &&
                        refs.get("pressValue") === event.value,
                    target: "idle",
                    actions: ["cancelPress", "endItemInteractions"],
                },
                "ITEM.BLUR": {
                    guard: ({ event, refs }) =>
                        event.type === "ITEM.BLUR" &&
                        refs.get("pressSource") === "keyboard" &&
                        refs.get("pressValue") === event.value,
                    target: "idle",
                    actions: ["cancelPress", "handleBlur"],
                },
            },
        },
    },

    implementations: {
        effects: {
            trackFormControl({ context, host }) {
                return host.formControl?.track({
                    part: "root",
                    onFieldsetDisabledChange(disabled) {
                        context.set("fieldsetDisabled", disabled);
                    },
                });
            },

            cleanupInteractions({ prop, context, refs, parts, host }) {
                return () => {
                    endAllInteractions({ prop, context, refs, parts, host });
                };
            },

            trackPointerRelease({ refs, parts, host, send }) {
                if (refs.get("pressId") === null) {
                    send({ type: "ITEM.PRESS.CANCEL" });
                    return;
                }
                if (refs.get("pressSource") !== "pointer") return;
                return host.pointerCapture?.trackGlobalRelease?.(
                    () => send({ type: "ITEM.PRESS.END", source: "pointer" }),
                    () => send({ type: "ITEM.PRESS.CANCEL" }),
                    refs.get("pressTarget") ?? parts.get("root"),
                );
            },
        },

        actions: {
            startPress({ event, prop, context, refs, parts }) {
                if (event.type !== "ITEM.PRESS.START") return;
                refs.set("pressSource", event.source);
                refs.set("pressValue", event.value);
                refs.set("pressTarget", event.target);
                context.set("activeValue", event.value);
                if (refs.get("pressId") !== null) return;
                if (event.pointer !== "virtual") {
                    refs.get("clickTimerCleanup")?.();
                    refs.set("clickTimerCleanup", null);
                    refs.set("clickPendingValue", event.value);
                }
                const id = allocatePressId();
                refs.set("pressId", id);
                refs.set("pressPointer", event.pointer);
                itemSource(prop, event.value)?.emit(
                    {
                        type: "press",
                        id,
                        origin: event.origin,
                        pointer: event.pointer,
                    },
                    event.target ?? parts.get("root"),
                );
            },

            releasePress({ event, prop, context, refs, parts, host }) {
                const target =
                    event.type === "ITEM.PRESS.END" ? event.target : undefined;
                endPress(
                    "release",
                    { prop, context, refs, parts, host },
                    target,
                );
            },

            cancelPress({ event, prop, context, refs, parts, host }) {
                const target =
                    event.type === "ITEM.PRESS.CANCEL" ||
                    event.type === "ITEM.BLUR"
                        ? event.target
                        : undefined;
                endPress(
                    "cancel",
                    { prop, context, refs, parts, host },
                    target,
                );
            },

            handleBlur({ event, prop, context, refs, parts }) {
                if (event.type !== "ITEM.BLUR") return;
                if (context.get("focusedValue") === event.value) {
                    context.set("focusedValue", null);
                    context.set("focusVisibleValue", null);
                }
                if (refs.get("focusedValue") !== event.value) return;
                refs.set("focusedValue", null);
                refs.set("focusedVisible", undefined);
                itemSource(prop, event.value)?.emit(
                    { type: "blur" },
                    event.target ?? parts.get("root"),
                );
            },

            endItemInteractions({ event, prop, context, refs, parts }) {
                if (event.type !== "ITEM.DISABLE") return;
                const origin = parts.get("root");
                if (refs.get("hoveredValue") === event.value) {
                    refs.set("hoveredValue", null);
                    context.set("hoveredValue", null);
                    itemSource(prop, event.value)?.emit(
                        { type: "hoverExit" },
                        origin,
                    );
                }
                if (refs.get("focusedValue") === event.value) {
                    refs.set("focusedValue", null);
                    refs.set("focusedVisible", undefined);
                    context.set("focusedValue", null);
                    context.set("focusVisibleValue", null);
                    itemSource(prop, event.value)?.emit(
                        { type: "blur" },
                        origin,
                    );
                }
                if (refs.get("clickPendingValue") === event.value) {
                    refs.get("clickTimerCleanup")?.();
                    refs.set("clickTimerCleanup", null);
                    refs.set("clickPendingValue", null);
                }
            },
        },
    },
});
