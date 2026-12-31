import type { PinInputApi, PinInputService } from "./pin-input.types";

const defaultInputLabel = (index: number, length: number) =>
    `pin code ${index + 1} of ${length}`;

export function createPinInputApi(service: PinInputService): PinInputApi {
    const id = service.prop("id");
    const customIds = service.prop("ids");
    const count = service.prop("count");
    const translations = service.prop("translations");

    const ids: PinInputApi["ids"] = {
        root: customIds?.root ?? `pin-input:${id}`,
        hiddenInput: customIds?.hiddenInput ?? `pin-input:${id}:hidden`,
        label: customIds?.label ?? `pin-input:${id}:label`,
        control: customIds?.control ?? `pin-input:${id}:control`,
        input: (index: number) =>
            customIds?.input?.(String(index)) ??
            `pin-input:${id}:input:${index}`,
    };

    return {
        items: service.computed("items"),
        value: service.computed("normalizedValue"),
        valueAsString: service.computed("valueAsString"),
        complete: service.computed("isValueComplete"),
        focusedIndex: service.context.get("focusedIndex"),
        count,
        dir: service.prop("dir"),
        type: service.prop("type"),
        pattern: service.prop("pattern"),
        otp: service.prop("otp"),
        mask: service.prop("mask"),
        autoFocus: service.prop("autoFocus"),
        autoSubmit: service.prop("autoSubmit"),
        selectOnFocus: service.prop("selectOnFocus"),
        blurOnComplete: service.prop("blurOnComplete"),
        placeholder: service.prop("placeholder"),
        disabled: service.computed("isDisabled"),
        invalid: service.prop("invalid"),
        required: service.prop("required"),
        readOnly: service.prop("readOnly"),
        name: service.prop("name"),
        form: service.prop("form"),
        ids,

        getInputLabel(index: number) {
            return (translations?.inputLabel ?? defaultInputLabel)(
                index,
                count,
            );
        },
        setValue(value) {
            service.send({ type: "VALUE.SET", value });
        },
        clearValue() {
            service.send({ type: "VALUE.CLEAR" });
        },
        setValueAtIndex(index, value) {
            service.send({ type: "VALUE.SET_AT_INDEX", index, value });
        },
        focus() {
            service.send({ type: "FOCUS" });
        },
    };
}
