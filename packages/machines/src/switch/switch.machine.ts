// Pure, platform-agnostic switch state machine on @pureform/fsm-core.
// Zero DOM globals, zero Zag imports.

import {
    createInteractionSource,
    IDLE_INTERACTION_STATE,
    type InteractionState,
    type MutableInteractionSource,
} from "@pureform/binding-core/interaction";
import { createMachine } from "@pureform/fsm-core";
import type { Params } from "@pureform/fsm-core";

import { allocatePressId } from "../interaction/emitter";
import type { SwitchSchema } from "./switch.types";

function activeSource(
    prop: Params<SwitchSchema>["prop"],
    refs: Params<SwitchSchema>["refs"],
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
    prop: Params<SwitchSchema>["prop"],
    refs: Params<SwitchSchema>["refs"],
    context: Params<SwitchSchema>["context"],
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
    params: Pick<Params<SwitchSchema>, "prop" | "refs" | "parts" | "host">,
    target?: unknown,
): void {
    const id = params.refs.get("pressId");
    const pointer = params.refs.get("pressPointer");
    params.refs.set("pressTarget", undefined);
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
    params: Pick<Params<SwitchSchema>, "prop" | "refs" | "parts" | "host">,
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

export const machine = createMachine<SwitchSchema>({
    id: "switch",

    props({ props: raw }) {
        return {
            ...raw,
            id: raw.id ?? "switch",
            defaultChecked: raw.defaultChecked ?? false,
            value: raw.value ?? "on",
        };
    },

    initialState() {
        return "idle";
    },

    context({ prop, bindable }) {
        return {
            checked: bindable<boolean>(() => ({
                defaultValue: prop("defaultChecked"),
                value: prop("checked"),
                onChange(checked) {
                    prop("onCheckedChange")?.({ checked });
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
            pressTarget: undefined,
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
        checked: ({ context }) => context.get("checked"),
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
                ({ event, prop, refs, parts }) => {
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
                ({ event, prop, refs, parts }) => {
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
                ({ event, prop, context, refs, parts }) => {
                    if (event.type !== "FOCUS") return;
                    context.set("focused", true);
                    if (refs.get("focusedVisible") === event.visible) return;
                    refs.set("focusedVisible", event.visible);
                    activeSource(prop, refs).emit(
                        { type: "focus", visible: event.visible },
                        event.target ?? parts.get("input") ?? parts.get("root"),
                    );
                },
            ],
        },

        BLUR: {
            actions: [
                ({ event, prop, context, refs, parts }) => {
                    if (event.type !== "BLUR") return;
                    context.set("focused", false);
                    if (refs.get("focusedVisible") === undefined) return;
                    refs.set("focusedVisible", undefined);
                    activeSource(prop, refs).emit(
                        { type: "blur" },
                        event.target ?? parts.get("input") ?? parts.get("root"),
                    );
                },
            ],
        },

        CLICK: {
            guard: ({ computed }) => !computed("disabled"),
            actions: [
                ({ event, prop, refs, parts }) => {
                    if (event.type !== "CLICK") return;
                    if (
                        !refs.get("clickPending") &&
                        refs.get("pressId") === null
                    ) {
                        const id = allocatePressId();
                        const source = activeSource(prop, refs);
                        const origin =
                            event.target ??
                            parts.get("input") ??
                            parts.get("root");
                        source.emit(
                            {
                                type: "press",
                                id,
                                origin: "center",
                                pointer: "virtual",
                            },
                            origin,
                        );
                        source.emit({ type: "release", id }, origin);
                    }
                    refs.set("clickPending", false);
                },
            ],
        },

        "CHECKED.TOGGLE": {
            guard: ({ computed }) => computed("interactive"),
            actions: [
                ({ context }) => {
                    context.set("checked", !context.get("checked"));
                },
            ],
        },

        "CHECKED.SET": {
            guard: ({ event, computed }) =>
                event.type === "CHECKED.SET" &&
                (computed("interactive") || Boolean(event.isTrusted)),
            actions: [
                ({ event, context }) => {
                    if (event.type !== "CHECKED.SET") return;
                    context.set("checked", event.checked);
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
            on: {
                "PRESS.END": {
                    guard: ({ event, refs }) =>
                        event.type === "PRESS.END" &&
                        (!event.source ||
                            refs.get("pressSource") === event.source),
                    target: "idle",
                    actions: ["releasePress"],
                },
                "PRESS.CANCEL": {
                    target: "idle",
                    actions: ["cancelPress"],
                },
                BLUR: {
                    guard: ({ refs }) => refs.get("pressSource") === "keyboard",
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
                    part: "input",
                    onFieldsetDisabledChange(disabled) {
                        context.set("fieldsetDisabled", disabled);
                    },
                });
            },

            trackInteractionSource({ prop, context, refs, parts, host }) {
                followSource(prop, refs, context);
                return () => {
                    endAllInteractions({ prop, refs, parts, host });
                    refs.get("unfollowSource")?.();
                    refs.set("unfollowSource", null);
                };
            },

            trackPointerRelease({ refs, parts, host, send }) {
                if (refs.get("pressId") === null) {
                    send({ type: "PRESS.CANCEL" });
                    return;
                }
                if (refs.get("pressSource") !== "pointer") return;
                return host.pointerCapture?.trackGlobalRelease?.(
                    () => send({ type: "PRESS.END", source: "pointer" }),
                    () => send({ type: "PRESS.CANCEL" }),
                    refs.get("pressTarget") ?? parts.get("root"),
                );
            },
        },

        actions: {
            startPress({ event, prop, refs, parts }) {
                if (event.type !== "PRESS.START") return;
                refs.set("pressSource", event.source);
                refs.set("pressTarget", event.target);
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

            releasePress({ event, prop, refs, parts, host }) {
                refs.set("pressSource", null);
                const target =
                    event.type === "PRESS.END" ? event.target : undefined;
                endPress("release", { prop, refs, parts, host }, target);
            },

            cancelPress({ event, prop, refs, parts, host }) {
                refs.set("pressSource", null);
                const target =
                    event.type === "PRESS.CANCEL" || event.type === "BLUR"
                        ? event.target
                        : undefined;
                endPress("cancel", { prop, refs, parts, host }, target);
            },

            handleBlur({ event, prop, context, refs, parts }) {
                context.set("focused", false);
                if (refs.get("focusedVisible") === undefined) return;
                refs.set("focusedVisible", undefined);
                const target = event.type === "BLUR" ? event.target : undefined;
                activeSource(prop, refs).emit(
                    { type: "blur" },
                    target ?? parts.get("input") ?? parts.get("root"),
                );
            },
        },
    },
});
