import { IDLE_INTERACTION_STATE } from "@pureform/binding-core/interaction";
import type { Service } from "@pureform/fsm-core";

import type { SwitchApi, SwitchSchema } from "./switch.types";

/** Creates the platform-agnostic state and action API for a running switch service. */
export function createSwitchApi(service: Service<SwitchSchema>): SwitchApi {
    const disabled = service.computed("disabled");
    const checked = service.computed("checked");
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
        disabled,
        readOnly,
        invalid,
        required,
        focused,
        focusVisible,
        hovered,
        pressed,

        setChecked(next: boolean, isTrusted?: boolean) {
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

        pressEnd(target, source) {
            service.send({ type: "PRESS.END", source, target });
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
