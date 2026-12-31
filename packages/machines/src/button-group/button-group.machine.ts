// Pure, platform-agnostic button-group (toggle-group) state machine on @pureform/fsm-core.
// Zero DOM globals, zero Zag imports.

import { createMachine } from "@pureform/fsm-core";

import type { ButtonGroupSchema } from "./button-group.types";

const sameValues = (a: readonly string[], b: readonly string[]): boolean =>
    a.length === b.length && a.every((item, index) => item === b[index]);

const nextSelection = (
    current: readonly string[],
    target: string,
    multiple: boolean,
    deselectable: boolean,
): string[] => {
    const selected = current.includes(target);
    if (multiple) {
        if (selected) {
            return current.filter((item) => item !== target);
        }
        return [...current, target];
    }
    if (selected) {
        return deselectable ? [] : [...current];
    }
    return [target];
};

export const machine = createMachine<ButtonGroupSchema>({
    id: "button-group",

    props({ props: raw }) {
        return {
            ...raw,
            id: raw.id ?? "button-group",
            dir: raw.dir ?? "ltr",
            defaultValue: raw.defaultValue ?? [],
            multiple: raw.multiple ?? false,
            deselectable: raw.deselectable ?? true,
            disabled: Boolean(raw.disabled),
            rovingFocus: raw.rovingFocus ?? true,
            loopFocus: raw.loopFocus ?? true,
            orientation: raw.orientation ?? "horizontal",
            isWithinToolbar: Boolean(raw.isWithinToolbar),
        };
    },

    initialState() {
        return "idle";
    },

    context({ prop, bindable }) {
        return {
            value: bindable<string[]>(() => ({
                defaultValue: prop("defaultValue"),
                value: prop("value"),
                isEqual: sameValues,
                onChange(value) {
                    prop("onValueChange")?.({ value });
                },
            })),
            focusedValue: bindable<string | null>(() => ({
                defaultValue: null,
            })),
            disabledValues: bindable<string[]>(() => ({
                defaultValue: [],
                isEqual: sameValues,
            })),
        };
    },

    watch({ track, prop, context }) {
        track(
            () => [prop("disabled")],
            () => {
                if (prop("disabled")) {
                    context.set("focusedValue", null);
                }
            },
        );
    },

    on: {
        "VALUE.SET": {
            guard: ({ prop }) => !prop("disabled"),
            actions: [
                ({ event, context }) => {
                    if (event.type !== "VALUE.SET") return;
                    context.set("value", [...event.value]);
                },
            ],
        },

        "VALUE.TOGGLE": {
            guard: ({ event, prop }) =>
                event.type === "VALUE.TOGGLE" &&
                !prop("disabled") &&
                !event.disabled,
            actions: [
                ({ event, prop, context }) => {
                    if (event.type !== "VALUE.TOGGLE") return;
                    const next = nextSelection(
                        context.get("value"),
                        event.value,
                        prop("multiple"),
                        prop("deselectable"),
                    );
                    context.set("value", next);
                },
            ],
        },

        "ITEM.FOCUS": {
            guard: ({ prop }) => !prop("disabled"),
            actions: [
                ({ event, context }) => {
                    if (event.type !== "ITEM.FOCUS") return;
                    context.set("focusedValue", event.value);
                },
            ],
        },

        "ITEM.BLUR": {
            actions: [
                ({ event, context }) => {
                    if (event.type !== "ITEM.BLUR") return;
                    if (
                        event.value === undefined ||
                        context.get("focusedValue") === event.value
                    ) {
                        context.set("focusedValue", null);
                    }
                },
            ],
        },

        "ITEM.DISABLED": {
            actions: [
                ({ event, context }) => {
                    if (event.type !== "ITEM.DISABLED") return;
                    const current = context.get("disabledValues");
                    const has = current.includes(event.value);
                    if (event.disabled && !has) {
                        context.set("disabledValues", [
                            ...current,
                            event.value,
                        ]);
                    } else if (!event.disabled && has) {
                        context.set(
                            "disabledValues",
                            current.filter((v) => v !== event.value),
                        );
                    }
                    if (
                        event.disabled &&
                        context.get("focusedValue") === event.value
                    ) {
                        context.set("focusedValue", null);
                    }
                },
            ],
        },
    },

    states: {
        idle: {},
    },
});
