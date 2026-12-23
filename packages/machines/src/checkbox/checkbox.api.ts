import { IDLE_INTERACTION_STATE } from "@pureform/binding-core/interaction";
import type { Service } from "@pureform/fsm-core";

import type {
    CheckboxApi,
    CheckboxSchema,
    CheckedState,
} from "./checkbox.types";

/** Creates the platform-agnostic state and action API for a running checkbox service. */
export function createCheckboxApi(
    service: Service<CheckboxSchema>,
): CheckboxApi {
    const disabled = service.computed("disabled");
    const checkedState = service.context.get("checked");
    const checked = service.computed("checked");
    const indeterminate = service.computed("indeterminate");
    const readOnly = Boolean(service.prop("readOnly"));
    const invalid = Boolean(service.prop("invalid"));
    const required = Boolean(service.prop("required"));
    const interaction = disabled
        ? IDLE_INTERACTION_STATE
        : service.context.get("interaction");
    const pressed = !disabled && interaction.pressed;
    const focused = !disabled && service.context.get("focused");
    const focusVisible = !disabled && interaction.focusVisible;
    const hovered = !disabled && interaction.hovered;

    return {
        checked,
        indeterminate,
        checkedState,
        disabled,
        readOnly,
        invalid,
        required,
        focused,
        focusVisible,
        hovered,
        pressed,

        setChecked(next: CheckedState, isTrusted?: boolean) {
            service.send({ type: "CHECKED.SET", checked: next, isTrusted });
        },

        toggleChecked() {
            service.send({ type: "CHECKED.TOGGLE" });
        },

        pressStart(source, origin, pointer, target) {
            service.send({
                type: "PRESS.START",
                source,
                origin,
                pointer,
                target,
            });
        },

        pressEnd(target) {
            service.send({ type: "PRESS.END", target });
        },

        pressCancel(target) {
            service.send({ type: "PRESS.CANCEL", target });
        },

        hoverEnter(target) {
            service.send({ type: "HOVER.ENTER", target });
        },

        hoverExit(target) {
            service.send({ type: "HOVER.EXIT", target });
        },

        focusIn(visible, target) {
            service.send({ type: "FOCUS", visible, target });
        },

        blur(target) {
            service.send({ type: "BLUR", target });
        },

        click(detail, target) {
            service.send({ type: "CLICK", detail, target });
        },
    };
}
