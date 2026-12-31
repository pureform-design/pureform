import { createMachine } from "@pureform/fsm-core";

import type {
    RatingGroupMachine,
    RatingGroupSchema,
} from "./rating-group.types";

const defaultRatingValueText = (index: number): string =>
    index === 1 ? "1 star" : `${index} stars`;

const clampValue = (
    value: number,
    count: number,
    allowHalf: boolean,
): number => {
    if (!Number.isFinite(value) || value <= 0) return 0;
    const clamped = Math.min(count, value);
    return allowHalf ? Math.round(clamped * 2) / 2 : Math.round(clamped);
};

export const machine: RatingGroupMachine = createMachine<RatingGroupSchema>({
    id: "rating-group",
    props({ props }) {
        return {
            id: props.id ?? "rating-group",
            dir: props.dir ?? "ltr",
            ids: props.ids ?? {},
            name: props.name,
            form: props.form,
            count: Math.max(1, Math.floor(props.count ?? 5)),
            value: props.value,
            defaultValue: props.defaultValue ?? 0,
            allowHalf: props.allowHalf ?? false,
            readOnly: props.readOnly ?? false,
            disabled: props.disabled ?? false,
            invalid: props.invalid ?? false,
            required: props.required ?? false,
            autoFocus: props.autoFocus ?? false,
            translations: {
                ratingValueText:
                    props.translations?.ratingValueText ??
                    defaultRatingValueText,
            },
            onValueChange: props.onValueChange,
            onHoverChange: props.onHoverChange,
        };
    },

    initialState() {
        return "idle";
    },

    context({ bindable, prop }) {
        return {
            value: bindable<number>(() => ({
                defaultValue: prop("defaultValue"),
                value: prop("value"),
                onChange(value) {
                    prop("onValueChange")?.({ value });
                },
            })),
            hoveredValue: bindable<number>(() => ({
                defaultValue: -1,
                onChange(hoveredValue) {
                    prop("onHoverChange")?.({ hoveredValue });
                },
            })),
            fieldsetDisabled: bindable<boolean>(() => ({
                defaultValue: false,
            })),
        };
    },

    computed: {
        isDisabled({ context, prop }) {
            return prop("disabled") || context.get("fieldsetDisabled");
        },
        isInteractive({ computed, prop }) {
            return !computed("isDisabled") && !prop("readOnly");
        },
        isHovering({ context }) {
            return context.get("hoveredValue") > -1;
        },
    },

    watch({ track, prop, action }) {
        track(
            () => [prop("allowHalf")],
            () => {
                action(["roundValue"]);
            },
        );
    },

    effects: ["trackFormControl"],

    states: {
        idle: {
            on: {
                "VALUE.SET": { actions: ["setValue"] },
                "VALUE.CLEAR": { actions: ["clearValue"] },
                "ITEM.CLICK": {
                    guard: "isInteractive",
                    actions: ["clickItem"],
                },
                "ITEM.POINTER_OVER": {
                    guard: "isInteractive",
                    actions: ["hoverItem"],
                },
                "GROUP.POINTER_LEAVE": {
                    actions: ["clearHover"],
                },
                "ITEM.ARROW_PREV": {
                    guard: "isInteractive",
                    actions: ["clearHover", "stepPrev"],
                },
                "ITEM.ARROW_NEXT": {
                    guard: "isInteractive",
                    actions: ["clearHover", "stepNext"],
                },
                "ITEM.HOME": {
                    guard: "isInteractive",
                    actions: ["clearHover", "setHome"],
                },
                "ITEM.END": {
                    guard: "isInteractive",
                    actions: ["clearHover", "setEnd"],
                },
                "ITEM.SPACE": {
                    guard: "isInteractive",
                    actions: ["clearHover", "setFromSpace"],
                },
                "FIELDSET.DISABLED_CHANGE": {
                    actions: ["syncFieldsetDisabled"],
                },
                "FORM.RESET": {
                    actions: ["clearHover", "resetValue"],
                },
            },
        },
    },

    implementations: {
        guards: {
            isInteractive({ computed }) {
                return computed("isInteractive");
            },
        },

        actions: {
            setValue({ context, event, prop }) {
                if (event.type !== "VALUE.SET") return;
                context.set(
                    "value",
                    clampValue(event.value, prop("count"), prop("allowHalf")),
                );
            },
            clearValue({ context }) {
                context.set("value", 0);
            },
            resetValue({ context, prop }) {
                context.set(
                    "value",
                    clampValue(
                        prop("defaultValue"),
                        prop("count"),
                        prop("allowHalf"),
                    ),
                );
            },
            clickItem({ context, event, prop }) {
                if (event.type !== "ITEM.CLICK") return;
                const raw =
                    event.half && prop("allowHalf")
                        ? event.index - 0.5
                        : event.index;
                context.set(
                    "value",
                    clampValue(raw, prop("count"), prop("allowHalf")),
                );
            },
            hoverItem({ context, event, prop }) {
                if (event.type !== "ITEM.POINTER_OVER") return;
                const raw =
                    event.half && prop("allowHalf")
                        ? event.index - 0.5
                        : event.index;
                context.set(
                    "hoveredValue",
                    clampValue(raw, prop("count"), prop("allowHalf")),
                );
            },
            clearHover({ context }) {
                context.set("hoveredValue", -1);
            },
            stepPrev({ context, prop }) {
                const allowHalf = prop("allowHalf");
                const step = allowHalf ? 0.5 : 1;
                const current = context.get("value");
                const next = Math.max(0, current - step);
                context.set(
                    "value",
                    clampValue(next, prop("count"), allowHalf),
                );
            },
            stepNext({ context, prop }) {
                const allowHalf = prop("allowHalf");
                const step = allowHalf ? 0.5 : 1;
                const current = context.get("value");
                const next = current <= 0 ? step : current + step;
                context.set(
                    "value",
                    clampValue(next, prop("count"), allowHalf),
                );
            },
            setHome({ context, prop }) {
                const allowHalf = prop("allowHalf");
                context.set("value", allowHalf ? 0.5 : 1);
            },
            setEnd({ context, prop }) {
                context.set("value", prop("count"));
            },
            setFromSpace({ context, event, prop }) {
                if (event.type !== "ITEM.SPACE") return;
                const current = context.get("value");
                if (current <= 0) {
                    context.set(
                        "value",
                        clampValue(
                            event.index,
                            prop("count"),
                            prop("allowHalf"),
                        ),
                    );
                }
            },
            roundValue({ context, prop }) {
                if (prop("allowHalf")) return;
                const current = context.get("value");
                if (!Number.isInteger(current)) {
                    context.set(
                        "value",
                        clampValue(current, prop("count"), false),
                    );
                }
            },
            syncFieldsetDisabled({ context, event }) {
                if (event.type !== "FIELDSET.DISABLED_CHANGE") return;
                context.set("fieldsetDisabled", event.disabled);
            },
        },

        effects: {
            trackFormControl({ host, send }) {
                return host.formControl?.track({
                    part: "hiddenInput",
                    onFieldsetDisabledChange(disabled) {
                        send({ type: "FIELDSET.DISABLED_CHANGE", disabled });
                    },
                    onReset() {
                        send({ type: "FORM.RESET" });
                    },
                });
            },
        },
    },
});
