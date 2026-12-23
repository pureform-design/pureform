// Pure button state machine built on @pureform/fsm-core.
// Zero DOM globals, zero framework imports.

import {
    createInteractionSource,
    IDLE_INTERACTION_STATE,
    type InteractionState,
    type MutableInteractionSource,
} from "@pureform/binding-core/interaction";
import { createMachine } from "@pureform/fsm-core";
import type { Params } from "@pureform/fsm-core";

import { allocatePressId } from "../interaction/emitter";
import type { ButtonProps, ButtonSchema } from "./button.types";

function activeSource(
    prop: Params<ButtonSchema>["prop"],
    refs: Params<ButtonSchema>["refs"],
): MutableInteractionSource {
    const provided = prop("interactionSource");
    if (provided) return provided;
    let own = refs.get("ownSource");
    if (!own) {
        own = createInteractionSource();
        refs.set("ownSource", own);
    }
    return own;
}

function followSource(
    prop: Params<ButtonSchema>["prop"],
    refs: Params<ButtonSchema>["refs"],
    context: Params<ButtonSchema>["context"],
): void {
    refs.get("unfollowSource")?.();
    const source = activeSource(prop, refs);
    context.set("interaction", source.state);
    refs.set(
        "unfollowSource",
        source.subscribe((_, state) => context.set("interaction", state)),
    );
}

function endPress(
    kind: "release" | "cancel",
    params: Pick<Params<ButtonSchema>, "prop" | "refs" | "parts" | "host">,
    target?: unknown,
): void {
    const id = params.refs.get("pressId");
    const pointer = params.refs.get("pressPointer");
    if (id === null) return;
    params.refs.set("pressId", null);
    params.refs.set("pressPointer", null);
    const origin = target ?? params.parts.get("root");
    activeSource(params.prop, params.refs).emit({ type: kind, id }, origin);
    if (pointer && pointer !== "virtual") {
        params.refs.get("clickTimerCleanup")?.();
        if (kind === "cancel") {
            params.refs.set("clickPending", false);
            params.refs.set("clickTimerCleanup", null);
        } else if (params.host.timer) {
            const cleanup = params.host.timer.setTimeout(() => {
                params.refs.set("clickPending", false);
                params.refs.set("clickTimerCleanup", null);
            }, 0);
            params.refs.set("clickTimerCleanup", cleanup);
        } else {
            const handle = setTimeout(() => {
                params.refs.set("clickPending", false);
                params.refs.set("clickTimerCleanup", null);
            }, 0);
            params.refs.set("clickTimerCleanup", () => {
                clearTimeout(handle);
            });
        }
    }
}

function endAllInteractions(
    params: Pick<Params<ButtonSchema>, "prop" | "refs" | "parts" | "host">,
    target?: unknown,
): void {
    const origin = target ?? params.parts.get("root");
    endPress("cancel", params, origin);
    if (params.refs.get("hovered")) {
        params.refs.set("hovered", false);
        activeSource(params.prop, params.refs).emit(
            { type: "hoverExit" },
            origin,
        );
    }
    if (params.refs.get("focusedVisible") !== undefined) {
        params.refs.set("focusedVisible", undefined);
        activeSource(params.prop, params.refs).emit({ type: "blur" }, origin);
    }
    params.refs.get("clickTimerCleanup")?.();
    params.refs.set("clickTimerCleanup", null);
    params.refs.set("clickPending", false);
}

export const machine = createMachine<ButtonSchema>({
    id: "button",

    props({ props: raw }) {
        return {
            ...raw,
            id: raw.id ?? "button",
            type: raw.type ?? "button",
            toggle:
                raw.toggle ??
                (raw.selected !== undefined ||
                    raw.defaultSelected !== undefined),
            defaultSelected: raw.defaultSelected ?? false,
        };
    },

    initialState() {
        return "idle";
    },

    context({ prop, bindable }) {
        return {
            selected: bindable<boolean>(() => ({
                defaultValue: prop("defaultSelected"),
                value: prop("selected"),
                onChange(selected) {
                    prop("onSelectedChange")?.({ selected });
                },
            })),
            focused: bindable<boolean>(() => ({ defaultValue: false })),
            fieldsetDisabled: bindable<boolean>(() => ({
                defaultValue: false,
            })),
            interaction: bindable<InteractionState>(() => ({
                defaultValue: IDLE_INTERACTION_STATE,
            })),
        };
    },

    refs() {
        return {
            pressSource: null,
            pressId: null,
            pressPointer: null,
            hovered: false,
            focusedVisible: undefined,
            clickPending: false,
            clickTimerCleanup: null,
            ownSource: undefined,
            unfollowSource: null,
        };
    },

    computed: {
        disabled: ({ prop, context }) =>
            Boolean(prop("disabled")) || context.get("fieldsetDisabled"),
    },

    watch({ track, prop, context, computed, refs, parts, host, send }) {
        track(
            () => [prop("disabled"), context.get("fieldsetDisabled")],
            () => {
                if (!computed("disabled")) return;
                send({ type: "PRESS.CANCEL" });
                context.set("focused", false);
                endAllInteractions({ prop, refs, parts, host });
            },
        );

        track(
            () => [prop("interactionSource")],
            () => {
                followSource(prop, refs, context);
            },
        );
    },

    effects: ["trackFormControl", "trackInteractionSource"],

    on: {
        "HOVER.ENTER": {
            guard: ({ computed }) => !computed("disabled"),
            actions: [
                ({ prop, refs, parts, event }) => {
                    if (event.type !== "HOVER.ENTER") return;
                    if (refs.get("hovered")) return;
                    refs.set("hovered", true);
                    activeSource(prop, refs).emit(
                        { type: "hoverEnter" },
                        event.target ?? parts.get("root"),
                    );
                },
            ],
        },
        "HOVER.EXIT": {
            actions: [
                ({ prop, refs, parts, event }) => {
                    if (event.type !== "HOVER.EXIT") return;
                    if (!refs.get("hovered")) return;
                    refs.set("hovered", false);
                    activeSource(prop, refs).emit(
                        { type: "hoverExit" },
                        event.target ?? parts.get("root"),
                    );
                },
            ],
        },
        FOCUS: {
            guard: ({ computed }) => !computed("disabled"),
            actions: [
                ({ prop, refs, context, parts, event }) => {
                    if (event.type !== "FOCUS") return;
                    context.set("focused", true);
                    if (refs.get("focusedVisible") === event.visible) return;
                    refs.set("focusedVisible", event.visible);
                    activeSource(prop, refs).emit(
                        { type: "focus", visible: event.visible },
                        event.target ?? parts.get("root"),
                    );
                },
            ],
        },
        BLUR: {
            actions: [
                ({ prop, refs, context, parts, event }) => {
                    if (event.type !== "BLUR") return;
                    context.set("focused", false);
                    if (refs.get("focusedVisible") !== undefined) {
                        refs.set("focusedVisible", undefined);
                        activeSource(prop, refs).emit(
                            { type: "blur" },
                            event.target ?? parts.get("root"),
                        );
                    }
                },
            ],
        },
        CLICK: {
            guard: ({ computed }) => !computed("disabled"),
            actions: [
                ({ prop, refs, context, parts, event }) => {
                    if (event.type !== "CLICK") return;
                    const duplicate =
                        refs.get("pressId") !== null ||
                        refs.get("clickPending") ||
                        (event.detail ?? 0) > 0;
                    refs.set("clickPending", false);
                    if (!duplicate) {
                        const origin = event.target ?? parts.get("root");
                        const id = allocatePressId();
                        const src = activeSource(prop, refs);
                        src.emit(
                            {
                                type: "press",
                                id,
                                origin: "center",
                                pointer: "virtual",
                            },
                            origin,
                        );
                        src.emit({ type: "release", id }, origin);
                    }
                    if (prop("toggle")) {
                        context.set("selected", (selected) => !selected);
                    }
                },
            ],
        },
        "SELECTED.TOGGLE": {
            guard: ({ prop, computed }) =>
                prop("toggle") && !computed("disabled"),
            actions: [
                ({ context }) => {
                    context.set("selected", (selected) => !selected);
                },
            ],
        },
        "SELECTED.SET": {
            guard: ({ prop }) => prop("toggle"),
            actions: [
                ({ context, event }) => {
                    if (event.type === "SELECTED.SET") {
                        context.set("selected", event.selected);
                    }
                },
            ],
        },
    },

    states: {
        idle: {
            on: {
                "PRESS.START": {
                    guard: ({ computed }) => !computed("disabled"),
                    target: "pressed",
                    actions: ["startPress"],
                },
            },
        },
        pressed: {
            effects: ["trackPointerRelease"],
            exit: ["clearPressSource"],
            on: {
                "PRESS.END": { target: "idle", actions: ["emitRelease"] },
                "PRESS.CANCEL": { target: "idle", actions: ["emitCancel"] },
                BLUR: {
                    guard: ({ refs }) => refs.get("pressSource") === "keyboard",
                    target: "idle",
                    actions: ["blurAndCancel"],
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

            trackInteractionSource({ prop, refs, context, parts, host }) {
                followSource(prop, refs, context);
                return () => {
                    endAllInteractions({ prop, refs, parts, host });
                    refs.get("unfollowSource")?.();
                    refs.set("unfollowSource", null);
                };
            },

            trackPointerRelease({ refs, host, send }) {
                if (refs.get("pressSource") !== "pointer") return;
                return host.pointerCapture?.trackGlobalRelease?.(
                    () => send({ type: "PRESS.END" }),
                    () => send({ type: "PRESS.CANCEL" }),
                );
            },
        },

        actions: {
            startPress({ prop, refs, parts, event }) {
                if (event.type !== "PRESS.START") return;
                refs.set("pressSource", event.source);
                if (refs.get("pressId") !== null) return;
                if (event.pointer !== "virtual") {
                    refs.get("clickTimerCleanup")?.();
                    refs.set("clickTimerCleanup", null);
                    refs.set("clickPending", true);
                }
                const id = allocatePressId();
                refs.set("pressId", id);
                refs.set("pressPointer", event.pointer);
                activeSource(prop, refs).emit(
                    {
                        type: "press",
                        id,
                        origin: event.origin,
                        pointer: event.pointer,
                    },
                    event.target ?? parts.get("root"),
                );
            },
            clearPressSource({ refs }) {
                refs.set("pressSource", null);
            },
            emitRelease({ prop, refs, parts, host, event }) {
                const target =
                    event.type === "PRESS.END" ? event.target : undefined;
                endPress("release", { prop, refs, parts, host }, target);
            },
            emitCancel({ prop, refs, parts, host, event }) {
                const target =
                    event.type === "PRESS.CANCEL" ? event.target : undefined;
                endPress("cancel", { prop, refs, parts, host }, target);
            },
            blurAndCancel({ prop, refs, context, parts, host, event }) {
                const target = event.type === "BLUR" ? event.target : undefined;
                context.set("focused", false);
                endPress("cancel", { prop, refs, parts, host }, target);
                if (refs.get("focusedVisible") !== undefined) {
                    refs.set("focusedVisible", undefined);
                    activeSource(prop, refs).emit(
                        { type: "blur" },
                        target ?? parts.get("root"),
                    );
                }
            },
        },
    },
});
