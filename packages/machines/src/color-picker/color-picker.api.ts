import { Color, parse } from "./color-picker.color";
import type {
    ColorChannel,
    ColorFormat,
    ColorPickerApi,
    ColorPickerService,
    ExtendedColorChannel,
    PositioningOptions,
    SwatchTriggerProps,
} from "./color-picker.types";

const toColor = (value: string | Color): Color =>
    typeof value === "string" ? parse(value) : value;

const resolveScopedId = (
    custom: string | ((id: string) => string) | undefined,
    key: string,
    fallback: string,
): string => {
    if (typeof custom === "function") return custom(key);
    if (typeof custom === "string") return `${custom}:${key}`;
    return fallback;
};

const formatChannelValueText = (
    channel: ColorChannel,
    raw: number,
    locale?: string,
): string => {
    if (channel === "hue") {
        try {
            return new Intl.NumberFormat(locale, {
                style: "unit",
                unit: "degree",
                maximumFractionDigits: 0,
            }).format(Math.round(raw));
        } catch {
            return `${Math.round(raw)}°`;
        }
    }
    if (channel === "alpha") {
        return new Intl.NumberFormat(locale, {
            style: "percent",
            maximumFractionDigits: 0,
        }).format(raw);
    }
    if (
        channel === "saturation" ||
        channel === "brightness" ||
        channel === "lightness"
    ) {
        return new Intl.NumberFormat(locale, {
            style: "percent",
            maximumFractionDigits: 0,
        }).format(raw / 100);
    }
    return new Intl.NumberFormat(locale, {
        maximumFractionDigits: 0,
    }).format(Math.round(raw));
};

export function connect(service: ColorPickerService): ColorPickerApi {
    const { state, context, prop, send } = service;
    const id = prop("id");
    const ids = prop("ids");
    const inline = Boolean(prop("inline"));
    const open = inline || state.hasTag("open");
    const value = context.get("value");
    const format = context.get("format");
    const formattedValue = value.toFormat(format);
    const disabled =
        Boolean(prop("disabled")) || context.get("fieldsetDisabled");
    const readOnly = Boolean(prop("readOnly"));

    return {
        open,
        inline,
        currentPlacement: context.get("currentPlacement"),
        value,
        valueAsString: value.toString("css"),
        format: context.get("format"),
        alpha: value.getChannelValue("alpha"),
        dragging: state.matches("dragging"),
        disabled,
        readOnly,
        required: Boolean(prop("required")),
        invalid: Boolean(prop("invalid")),
        dir: prop("dir") ?? "ltr",
        rootId: ids?.root ?? `color-picker:${id}`,
        labelId: ids?.label ?? `color-picker:${id}:label`,
        controlId: ids?.control ?? `color-picker:${id}:control`,
        triggerId: ids?.trigger ?? `color-picker:${id}:trigger`,
        positionerId: ids?.positioner ?? `color-picker:${id}:positioner`,
        contentId: ids?.content ?? `color-picker:${id}:content`,
        areaId: ids?.area ?? `color-picker:${id}:area`,
        areaThumbId: ids?.areaThumb ?? `color-picker:${id}:area-thumb`,
        valueTextId: ids?.valueText ?? `color-picker:${id}:value-text`,
        formatSelectId: ids?.formatSelect ?? `color-picker:${id}:format-select`,
        formatTriggerId:
            ids?.formatTrigger ?? `color-picker:${id}:format-trigger`,
        hiddenInputId: ids?.hiddenInput ?? `color-picker:${id}:hidden-input`,
        getChannelSliderId(channel: ColorChannel) {
            return resolveScopedId(
                ids?.channelSlider,
                channel,
                `color-picker:${id}:slider:${channel}`,
            );
        },
        getChannelSliderTrackId(channel: ColorChannel) {
            return resolveScopedId(
                ids?.channelSliderTrack,
                channel,
                `color-picker:${id}:slider-track:${channel}`,
            );
        },
        getChannelSliderThumbId(channel: ColorChannel) {
            return resolveScopedId(
                ids?.channelSliderThumb,
                channel,
                `color-picker:${id}:slider-thumb:${channel}`,
            );
        },
        getChannelSliderLabelId(channel: ColorChannel) {
            return resolveScopedId(
                ids?.channelSliderLabel,
                channel,
                `color-picker:${id}:slider-label:${channel}`,
            );
        },
        getChannelSliderValueTextId(channel: ColorChannel) {
            return resolveScopedId(
                ids?.channelSliderValueText,
                channel,
                `color-picker:${id}:slider-value-text:${channel}`,
            );
        },
        getChannelInputId(channel: ExtendedColorChannel) {
            return resolveScopedId(
                ids?.channelInput,
                channel,
                `color-picker:${id}:channel-input:${channel}`,
            );
        },
        setOpen(nextOpen: boolean) {
            if (inline) return;
            send({ type: nextOpen ? "OPEN" : "CLOSE" });
        },
        reposition(options?: Partial<PositioningOptions>) {
            if (options?.placement) {
                send({ type: "POSITIONING.SET", placement: options.placement });
            }
        },
        setValue(next: string | Color) {
            send({ type: "VALUE.SET", value: next });
        },
        setFormat(format: ColorFormat) {
            send({ type: "FORMAT.SET", format });
        },
        setAlpha(alpha: number) {
            send({
                type: "CHANNEL.SET",
                channel: "alpha",
                value: alpha,
                settle: true,
            });
        },
        setChannelValue(channel: ColorChannel, next: number) {
            send({ type: "CHANNEL.SET", channel, value: next, settle: true });
        },
        getChannelValue(channel: ColorChannel) {
            return formattedValue.getChannelValue(channel);
        },
        getChannelValueText(channel: ColorChannel, locale?: string) {
            return formatChannelValueText(
                channel,
                formattedValue.getChannelValue(channel),
                locale,
            );
        },
        getSwatchTriggerState(props: SwatchTriggerProps) {
            const swatchColor = toColor(props.value);
            return {
                value: swatchColor,
                valueAsString: swatchColor.toString("css"),
                checked: value.isEqual(swatchColor),
                disabled: disabled || readOnly || Boolean(props.disabled),
            };
        },
    };
}
