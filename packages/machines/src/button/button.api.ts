// Platform-agnostic button API built over @pureform/fsm-core.
// Zero DOM or framework imports.

import { IDLE_INTERACTION_STATE } from "@pureform/binding-core/interaction";
import type {
    PointerKind,
    PressOrigin,
} from "@pureform/binding-core/interaction";
import type { Service } from "@pureform/fsm-core";

import type { ButtonApi, ButtonSchema, PressSource } from "./button.types";

/** Creates the platform-agnostic state and action API for a running button service. */
export function createButtonApi(service: Service<ButtonSchema>): ButtonApi {
    const disabled = service.computed("disabled");
    const toggle = service.prop("toggle");
    // While disabled, interaction cannot be displayed; avoid subscribing to later cleanup.
    const interaction = disabled
        ? IDLE_INTERACTION_STATE
        : service.context.get("interaction");
    const pressed = !disabled && interaction.pressed;
    const focused = !disabled && service.context.get("focused");
    const focusVisible = !disabled && interaction.focusVisible;
    const hovered = !disabled && interaction.hovered;
    const selected = toggle && service.context.get("selected");

    return {
        pressed,
        focused,
        focusVisible,
        hovered,
        disabled,
        toggle,
        selected,

        setSelected(next: boolean) {
            service.send({ type: "SELECTED.SET", selected: next });
        },
        toggleSelected() {
            service.send({ type: "SELECTED.TOGGLE" });
        },
        pressStart(
            source: PressSource,
            origin: PressOrigin,
            pointer: PointerKind,
            target?: unknown,
        ) {
            service.send({
                type: "PRESS.START",
                source,
                origin,
                pointer,
                target,
            });
        },
        pressEnd(target?: unknown) {
            service.send({ type: "PRESS.END", target });
        },
        pressCancel(target?: unknown) {
            service.send({ type: "PRESS.CANCEL", target });
        },
        hoverEnter(target?: unknown) {
            service.send({ type: "HOVER.ENTER", target });
        },
        hoverExit(target?: unknown) {
            service.send({ type: "HOVER.EXIT", target });
        },
        focusIn(visible: boolean, target?: unknown) {
            service.send({ type: "FOCUS", visible, target });
        },
        blur(target?: unknown) {
            service.send({ type: "BLUR", target });
        },
        click(detail?: number, target?: unknown) {
            service.send({ type: "CLICK", detail, target });
        },
    };
}
