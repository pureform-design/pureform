import { parseNumber } from "./number-input.machine";
import type { NumberInputApi, NumberInputService } from "./number-input.types";

export function connect(service: NumberInputService): NumberInputApi {
    const id = service.prop("id");
    const ids = service.prop("ids");
    const locale = service.prop("locale") ?? "en-US";
    const formatOptions = service.prop("formatOptions");
    const value = service.context.get("value");
    const valueAsNumber = parseNumber(value, locale, formatOptions);
    const min = service.prop("min") ?? Number.MIN_SAFE_INTEGER;
    const max = service.prop("max") ?? Number.MAX_SAFE_INTEGER;
    const step =
        service.prop("step") ?? (formatOptions?.style === "percent" ? 0.01 : 1);
    const smallStep = service.prop("smallStep") ?? step / 10;
    const largeStep = service.prop("largeStep") ?? 10;
    const translations = service.prop("translations");
    const allowOverflow = Boolean(service.prop("allowOverflow"));
    const disabled =
        Boolean(service.prop("disabled")) ||
        service.context.get("fieldsetDisabled");
    const readOnly = Boolean(service.prop("readOnly"));
    const required = Boolean(service.prop("required"));
    const empty = value.trim() === "";
    const isOutOfRange =
        !Number.isNaN(valueAsNumber) &&
        (valueAsNumber < min || valueAsNumber > max);
    const invalid = Boolean(service.prop("invalid")) || isOutOfRange;
    const focused = !service.state.matches("idle");
    const scrubbing = service.state.matches("scrubbing");
    const canIncrement =
        !disabled &&
        !readOnly &&
        (allowOverflow || Number.isNaN(valueAsNumber) || valueAsNumber < max);
    const canDecrement =
        !disabled &&
        !readOnly &&
        (allowOverflow || Number.isNaN(valueAsNumber) || valueAsNumber > min);

    const valueText = empty
        ? undefined
        : (translations?.valueText?.(value) ?? value);

    return {
        focused,
        scrubbing,
        invalid,
        empty,
        disabled,
        readOnly,
        required,
        value,
        valueAsNumber,
        valueText,
        min,
        max,
        step,
        smallStep,
        largeStep,
        isOutOfRange,
        canIncrement,
        canDecrement,
        dir: service.prop("dir") ?? "ltr",
        locale,
        rootId: ids?.root ?? `number-input:${id}`,
        labelId: ids?.label ?? `number-input:${id}:label`,
        controlId: ids?.control ?? `number-input:${id}:control`,
        inputId: ids?.input ?? `number-input:${id}:input`,
        valueTextId: ids?.valueText ?? `number-input:${id}:value-text`,
        incrementTriggerId: ids?.incrementTrigger ?? `number-input:${id}:inc`,
        decrementTriggerId: ids?.decrementTrigger ?? `number-input:${id}:dec`,
        scrubberId: ids?.scrubber ?? `number-input:${id}:scrubber`,
        focus() {
            service.send({ type: "FOCUS" });
        },
        setValue(next) {
            service.send({ type: "VALUE.SET", value: next });
        },
        clearValue() {
            service.send({ type: "VALUE.CLEAR" });
        },
        increment(by) {
            service.send({ type: "INPUT.INCREMENT", step: by });
        },
        decrement(by) {
            service.send({ type: "INPUT.DECREMENT", step: by });
        },
        setToMax() {
            service.send({ type: "INPUT.SET_MAX" });
        },
        setToMin() {
            service.send({ type: "INPUT.SET_MIN" });
        },
    };
}
