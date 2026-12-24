import { createMachine } from "@pureform/fsm-core";

import { Color, parse } from "./color-picker.color";
import type { ColorFormat, ColorPickerSchema } from "./color-picker.types";

const DEFAULT_COLOR = parse("#000000");

const toColor = (value: string | Color): Color =>
    typeof value === "string" ? parse(value) : value;

const isSameColorValue = (a: Color, b: Color): boolean => {
    const ah = a.toFormat("hsba");
    const bh = b.toFormat("hsba");
    return (
        a.format === b.format &&
        ah.getChannelValue("hue") === bh.getChannelValue("hue") &&
        ah.getChannelValue("saturation") === bh.getChannelValue("saturation") &&
        ah.getChannelValue("brightness") === bh.getChannelValue("brightness") &&
        ah.getChannelValue("alpha") === bh.getChannelValue("alpha")
    );
};

export const machine = createMachine<ColorPickerSchema>({
    props({ props }) {
        return {
            id: "",
            dir: "ltr",
            inline: false,
            defaultFormat: "hsba",
            defaultValue: DEFAULT_COLOR,
            ...props,
        };
    },

    exit: ["dispose"],

    refs({ prop }) {
        return {
            initialValue: prop("defaultValue") ?? DEFAULT_COLOR,
            pendingValue: null,
            onDispose: null,
        };
    },

    context({ bindable, prop }) {
        return {
            value: bindable<Color>(() => ({
                defaultValue: prop("defaultValue") ?? DEFAULT_COLOR,
                value: prop("value"),
            })),
            format: bindable<ColorFormat>(() => ({
                defaultValue: prop("defaultFormat") ?? "hsba",
                value: prop("format"),
            })),
            fieldsetDisabled: bindable<boolean>(() => ({
                defaultValue: false,
            })),
        };
    },

    initialState() {
        return "idle";
    },

    on: {
        "FIELDSET.DISABLED_CHANGE": {
            actions: ["setFieldsetDisabled"],
        },
        "FORM.RESET": {
            actions: ["resetValue"],
        },
        "FORMAT.SET": {
            actions: ["setFormat"],
        },
        "VALUE.SET": {
            actions: ["setValue"],
        },
    },

    states: {
        idle: {
            on: {
                "AREA.SET": [
                    {
                        guard: "isInteractiveDragging",
                        target: "dragging",
                        actions: ["applyAreaValue"],
                    },
                    {
                        guard: "isInteractive",
                        actions: ["applyAreaValue", "notifyValueChangeEnd"],
                    },
                ],
                "CHANNEL.SET": [
                    {
                        guard: "isInteractiveDragging",
                        target: "dragging",
                        actions: ["applyChannelValue"],
                    },
                    {
                        guard: "isInteractive",
                        actions: ["applyChannelValue", "notifyValueChangeEnd"],
                    },
                ],
            },
        },

        dragging: {
            on: {
                "AREA.SET": {
                    guard: "isInteractive",
                    actions: ["applyAreaValue"],
                },
                "CHANNEL.SET": {
                    guard: "isInteractive",
                    actions: ["applyChannelValue"],
                },
                "AREA.DRAG_END": {
                    target: "idle",
                    actions: ["notifyValueChangeEnd"],
                },
                "CHANNEL.DRAG_END": {
                    target: "idle",
                    actions: ["notifyValueChangeEnd"],
                },
            },
        },
    },

    implementations: {
        effects: {},
        guards: {
            isInteractive({ prop, context }) {
                return (
                    !prop("disabled") &&
                    !context.get("fieldsetDisabled") &&
                    !prop("readOnly")
                );
            },
            isInteractiveDragging({ prop, context, event }) {
                const interactive =
                    !prop("disabled") &&
                    !context.get("fieldsetDisabled") &&
                    !prop("readOnly");
                if (!interactive) return false;
                if (
                    (event.type === "AREA.SET" ||
                        event.type === "CHANNEL.SET") &&
                    event.dragging
                ) {
                    return true;
                }
                return false;
            },
        },

        actions: {
            setFieldsetDisabled({ context, event }) {
                if (event.type !== "FIELDSET.DISABLED_CHANGE") return;
                context.set("fieldsetDisabled", event.disabled);
            },

            resetValue({ context, refs, prop }) {
                const next = refs.get("initialValue");
                refs.set("pendingValue", null);
                context.set("value", next);
                prop("onValueChange")?.({
                    value: next,
                    valueAsString: next.toString("css"),
                });
            },

            setFormat({ context, prop, event }) {
                if (event.type !== "FORMAT.SET") return;
                if (context.get("format") === event.format) return;
                context.set("format", event.format);
                prop("onFormatChange")?.({ format: event.format });
            },

            setValue({ context, refs, prop, event }) {
                if (event.type !== "VALUE.SET") return;
                const next = toColor(event.value).toFormat(
                    context.get("format"),
                );
                const prev = context.get("value");
                if (isSameColorValue(prev, next)) return;
                refs.set("pendingValue", null);
                context.set("value", next);
                const details = {
                    value: next,
                    valueAsString: next.toString("css"),
                };
                prop("onValueChange")?.(details);
                if (event.settle) {
                    prop("onValueChangeEnd")?.(details);
                }
            },

            applyAreaValue({ context, refs, prop, event }) {
                if (event.type !== "AREA.SET") return;
                const current = context.get("value").toFormat("hsba");
                const xRange = current.getChannelRange(event.xChannel);
                const yRange = current.getChannelRange(event.yChannel);
                const xVal =
                    xRange.minValue +
                    event.x * (xRange.maxValue - xRange.minValue);
                const yVal =
                    yRange.minValue +
                    event.y * (yRange.maxValue - yRange.minValue);
                const next = current
                    .withChannelValue(event.xChannel, xVal)
                    .withChannelValue(event.yChannel, yVal);
                refs.set("pendingValue", next);
                context.set("value", next);
                prop("onValueChange")?.({
                    value: next,
                    valueAsString: next.toString("css"),
                });
            },

            applyChannelValue({ context, refs, prop, event }) {
                if (event.type !== "CHANNEL.SET") return;
                const current = context.get("value").toFormat("hsba");
                const next = current.withChannelValue(
                    event.channel,
                    event.value,
                );
                refs.set("pendingValue", next);
                context.set("value", next);
                prop("onValueChange")?.({
                    value: next,
                    valueAsString: next.toString("css"),
                });
            },

            notifyValueChangeEnd({ context, refs, prop }) {
                const settled =
                    refs.get("pendingValue") ?? context.get("value");
                refs.set("pendingValue", null);
                prop("onValueChangeEnd")?.({
                    value: settled,
                    valueAsString: settled.toString("css"),
                });
            },

            dispose({ refs }) {
                refs.get("onDispose")?.();
            },
        },
    },
});
