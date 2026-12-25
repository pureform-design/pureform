import { computeSegments } from "./date-input.machine";
import type {
    DateInputApi,
    DateInputService,
    DateValue,
    SegmentGroupProps,
} from "./date-input.types";

export function connect(service: DateInputService): DateInputApi {
    const { context, prop, send } = service;
    const id = prop("id");
    const locale = prop("locale") ?? "en-US";
    const value = context.get("value");
    const partials = context.get("partials");
    const disabled =
        Boolean(prop("disabled")) || context.get("fieldsetDisabled");

    return {
        value: value as readonly DateValue[],
        valueAsString: value.map((v) => (v ? v.toString().slice(0, 10) : "")),
        disabled,
        readOnly: Boolean(prop("readOnly")),
        required: Boolean(prop("required")),
        invalid: Boolean(prop("invalid")),
        dir: prop("dir") ?? "ltr",
        locale,
        rootId: `date-input:${id}`,
        labelId: `date-input:${id}:label`,
        controlId: `date-input:${id}:control`,
        getSegments(props?: SegmentGroupProps) {
            const index = props?.index ?? 0;
            return computeSegments(locale, value[index], partials[index], {
                index,
                activeSegment: context.get("activeSegment"),
                digitBuffer: context.get("digitBuffer"),
            });
        },
        setValue(next) {
            send({ type: "VALUE.SET", value: next });
        },
        clearValue() {
            send({ type: "VALUE.SET", value: [] });
        },
    };
}
