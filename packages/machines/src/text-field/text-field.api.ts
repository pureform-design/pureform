import type { TextFieldApi, TextFieldService } from "./text-field.types";

export function createApi(service: TextFieldService): TextFieldApi {
    const value = service.context.get("value");
    const disabled = service.computed("disabled");
    const invalid = service.computed("invalid");
    const focused = !disabled && service.state.matches("focused");
    const filled = service.computed("filled");
    const revealed = service.context.get("revealed");
    const counterMax = service.prop("counterMax");
    const counterText =
        counterMax === undefined
            ? undefined
            : `${value.length} / ${counterMax}`;

    return {
        value,
        focused,
        filled,
        disabled,
        invalid,
        errorText: service.computed("errorText"),
        counterText,
        overflow: service.computed("overflow"),
        revealed,
        visible: revealed,
        setRevealed(next) {
            service.send({ type: "REVEALED.SET", revealed: next });
        },
        setVisible(next) {
            service.send({ type: "REVEALED.SET", revealed: next });
        },
        toggleVisible() {
            service.send({ type: "VISIBILITY.TOGGLE" });
        },
        setValue(next) {
            service.send({ type: "VALUE.SET", value: next });
        },
        reset(next) {
            service.send({ type: "RESET", value: next });
        },
        focus() {
            service.host.focus?.focus("input");
        },
        commit() {
            service.send({ type: "COMMIT" });
        },
        markInvalid() {
            service.send({ type: "INVALID" });
        },
        syncValidity(validationMessage) {
            service.send({ type: "VALIDITY.SYNC", validationMessage });
        },
    };
}
