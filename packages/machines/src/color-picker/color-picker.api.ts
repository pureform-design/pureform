import { Color, parse } from "./color-picker.color";
import type {
    ColorChannel,
    ColorFormat,
    ColorPickerApi,
    ColorPickerService,
    SwatchTriggerProps,
} from "./color-picker.types";

const toColor = (value: string | Color): Color =>
    typeof value === "string" ? parse(value) : value;

export function connect(service: ColorPickerService): ColorPickerApi {
    const { state, context, prop, send } = service;
    const id = prop("id");
    const ids = prop("ids");
    const value = context.get("value");
    const disabled =
        Boolean(prop("disabled")) || context.get("fieldsetDisabled");
    const readOnly = Boolean(prop("readOnly"));

    return {
        value,
        valueAsString: value.toString("css"),
        format: context.get("format"),
        dragging: state.matches("dragging"),
        disabled,
        readOnly,
        required: Boolean(prop("required")),
        invalid: Boolean(prop("invalid")),
        dir: prop("dir") ?? "ltr",
        rootId: ids?.root ?? `color-picker:${id}`,
        labelId: ids?.label ?? `color-picker:${id}:label`,
        controlId: ids?.control ?? `color-picker:${id}:control`,
        contentId: ids?.content ?? `color-picker:${id}:content`,
        areaId: ids?.area ?? `color-picker:${id}:area`,
        areaThumbId: ids?.areaThumb ?? `color-picker:${id}:area-thumb`,
        hiddenInputId: ids?.hiddenInput ?? `color-picker:${id}:hidden-input`,
        setValue(next: string | Color) {
            send({ type: "VALUE.SET", value: next });
        },
        setFormat(format: ColorFormat) {
            send({ type: "FORMAT.SET", format });
        },
        setChannelValue(channel: ColorChannel, next: number) {
            send({ type: "CHANNEL.SET", channel, value: next, settle: true });
        },
        getChannelValue(channel: ColorChannel) {
            return value.getChannelValue(channel);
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
