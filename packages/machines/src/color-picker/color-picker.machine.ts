import { createMachine } from "@pureform/fsm-core";
import type { Placement } from "@pureform/fsm-host";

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
        const inline =
            props.inline ??
            (props.open === undefined && props.defaultOpen === undefined);
        return {
            id: "",
            dir: "ltr",
            defaultFormat: "hsba",
            defaultValue: DEFAULT_COLOR,
            closeOnSelect: false,
            openAutoFocus: true,
            closeOnEscape: true,
            closeOnInteractOutside: true,
            ...props,
            inline,
            positioning: {
                placement: "bottom-start",
                ...props.positioning,
            },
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
            currentPlacement: bindable<Placement>(() => ({
                defaultValue: prop("positioning")?.placement ?? "bottom-start",
            })),
        };
    },

    initialState({ prop }) {
        if (prop("inline")) return "open";
        return (prop("open") ?? prop("defaultOpen") ?? false)
            ? "open"
            : "closed";
    },

    watch({ track, action, prop }) {
        track(
            () => [prop("open"), prop("inline")],
            () => {
                action(["toggleVisibility"]);
            },
        );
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
        "POSITIONING.SET": {
            actions: ["setCurrentPlacement"],
        },
    },

    states: {
        closed: {
            on: {
                OPEN: [
                    {
                        guard: "isOpenControlled",
                        actions: ["invokeOnOpen"],
                    },
                    {
                        target: "open",
                        actions: ["invokeOnOpen"],
                    },
                ],
                TOGGLE: [
                    {
                        guard: "isOpenControlled",
                        actions: ["invokeOnOpen"],
                    },
                    {
                        target: "open",
                        actions: ["invokeOnOpen"],
                    },
                ],
                "CONTROLLED.OPEN": {
                    target: "open",
                },
                "SWATCH.SELECT": {
                    guard: "isInteractive",
                    actions: ["selectSwatch"],
                },
                "AREA.SET": {
                    guard: "isInteractive",
                    actions: ["applyAreaValue", "notifyValueChangeEnd"],
                },
                "CHANNEL.SET": {
                    guard: "isInteractive",
                    actions: ["applyChannelValue", "notifyValueChangeEnd"],
                },
            },
        },

        open: {
            tags: ["open"],
            on: {
                CLOSE: [
                    {
                        guard: "isPopoverOpenControlled",
                        actions: ["invokeOnClose"],
                    },
                    {
                        guard: "isNotInline",
                        target: "closed",
                        actions: ["invokeOnClose"],
                    },
                ],
                TOGGLE: [
                    {
                        guard: "isPopoverOpenControlled",
                        actions: ["invokeOnClose"],
                    },
                    {
                        guard: "isNotInline",
                        target: "closed",
                        actions: ["invokeOnClose"],
                    },
                ],
                "CONTROLLED.CLOSE": {
                    guard: "isNotInline",
                    target: "closed",
                },
                "SWATCH.SELECT": [
                    {
                        guard: "shouldCloseOnSelectControlled",
                        actions: ["selectSwatch", "invokeOnClose"],
                    },
                    {
                        guard: "shouldCloseOnSelect",
                        target: "closed",
                        actions: ["selectSwatch", "invokeOnClose"],
                    },
                    {
                        guard: "isInteractive",
                        actions: ["selectSwatch"],
                    },
                ],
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
                        actions: ["applyChannelValue"],
                    },
                ],
            },
        },

        dragging: {
            tags: ["open"],
            on: {
                CLOSE: [
                    {
                        guard: "isPopoverOpenControlled",
                        actions: ["invokeOnClose"],
                    },
                    {
                        guard: "isNotInline",
                        target: "closed",
                        actions: ["notifyValueChangeEnd", "invokeOnClose"],
                    },
                ],
                "CONTROLLED.CLOSE": {
                    guard: "isNotInline",
                    target: "closed",
                    actions: ["notifyValueChangeEnd"],
                },
                "AREA.SET": {
                    guard: "isInteractive",
                    actions: ["applyAreaValue"],
                },
                "CHANNEL.SET": {
                    guard: "isInteractive",
                    actions: ["applyChannelValue"],
                },
                "AREA.DRAG_END": {
                    target: "open",
                    actions: ["notifyValueChangeEnd"],
                },
                "CHANNEL.DRAG_END": {
                    target: "open",
                    actions: ["notifyValueChangeEnd"],
                },
            },
        },
    },

    implementations: {
        effects: {},
        guards: {
            isNotInline({ prop }) {
                return !prop("inline");
            },
            isOpenControlled({ prop }) {
                return prop("open") !== undefined;
            },
            isPopoverOpenControlled({ prop }) {
                return !prop("inline") && prop("open") !== undefined;
            },
            shouldCloseOnSelect({ prop, context }) {
                const interactive =
                    !prop("disabled") &&
                    !context.get("fieldsetDisabled") &&
                    !prop("readOnly");
                return (
                    interactive &&
                    !prop("inline") &&
                    Boolean(prop("closeOnSelect"))
                );
            },
            shouldCloseOnSelectControlled({ prop, context }) {
                const interactive =
                    !prop("disabled") &&
                    !context.get("fieldsetDisabled") &&
                    !prop("readOnly");
                return (
                    interactive &&
                    !prop("inline") &&
                    Boolean(prop("closeOnSelect")) &&
                    prop("open") !== undefined
                );
            },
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
            invokeOnOpen({ prop }) {
                prop("onOpenChange")?.({ open: true });
            },

            invokeOnClose({ prop }) {
                prop("onOpenChange")?.({ open: false });
            },

            toggleVisibility({ prop, state, send }) {
                if (prop("inline")) {
                    if (!state.hasTag("open")) {
                        send({ type: "CONTROLLED.OPEN" });
                    }
                    return;
                }
                const controlled = prop("open");
                if (controlled === undefined) return;
                const isOpen = state.hasTag("open");
                if (controlled && !isOpen) {
                    send({ type: "CONTROLLED.OPEN" });
                } else if (!controlled && isOpen) {
                    send({ type: "CONTROLLED.CLOSE" });
                }
            },

            setCurrentPlacement({ context, event }) {
                if (event.type !== "POSITIONING.SET") return;
                context.set("currentPlacement", event.placement);
            },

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
                if (isSameColorValue(prev, next)) {
                    if (event.settle && refs.get("pendingValue") !== null) {
                        refs.set("pendingValue", null);
                        prop("onValueChangeEnd")?.({
                            value: prev,
                            valueAsString: prev.toString("css"),
                        });
                    }
                    return;
                }
                refs.set("pendingValue", event.settle ? null : next);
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

            selectSwatch({ context, refs, prop, event }) {
                if (event.type !== "SWATCH.SELECT") return;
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
                prop("onValueChangeEnd")?.(details);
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

            applyChannelValue({ context, refs, prop, state, event }) {
                if (event.type !== "CHANNEL.SET") return;
                const prev = context.get("value");
                const current = prev.toFormat(context.get("format"));
                const next = current.withChannelValue(
                    event.channel,
                    event.value,
                );
                const shouldSettle =
                    !state.matches("dragging") &&
                    !event.dragging &&
                    event.settle !== false;
                if (isSameColorValue(prev, next)) {
                    if (shouldSettle && refs.get("pendingValue") !== null) {
                        refs.set("pendingValue", null);
                        prop("onValueChangeEnd")?.({
                            value: prev,
                            valueAsString: prev.toString("css"),
                        });
                    }
                    return;
                }
                refs.set("pendingValue", shouldSettle ? null : next);
                context.set("value", next);
                const details = {
                    value: next,
                    valueAsString: next.toString("css"),
                };
                prop("onValueChange")?.(details);
                if (shouldSettle) {
                    prop("onValueChangeEnd")?.(details);
                }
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
