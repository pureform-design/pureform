// Web DOM connector for the pure @pureform/machines/switch state machine.

import {
    dataAttr,
    isFocusVisible,
    pointerKind,
    tryClaimEvent,
} from "@pureform/fsm-web";
import * as switchControl from "@pureform/machines/switch";

import type { WebNormalizeProps } from "./button";

const identityNormalize: WebNormalizeProps = (props) => props;

export interface SwitchWebApi extends switchControl.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getControlProps: () => Record<string, unknown>;
    readonly getThumbProps: () => Record<string, unknown>;
    readonly getLabelProps: () => Record<string, unknown>;
    readonly getHiddenInputProps: () => Record<string, unknown>;
}

/** Connects a running switch FSM service to Web DOM attribute/event props. */
export function connectSwitchWeb(
    service: switchControl.Service,
    normalize: WebNormalizeProps = identityNormalize,
): SwitchWebApi {
    const api = switchControl.createApi(service);
    const id = service.prop("id");
    const ids = service.prop("ids");
    const dir = service.prop("dir");
    const label = service.prop("label");
    const name = service.prop("name");
    const form = service.prop("form");
    const value = service.prop("value");

    const rootId = ids?.root ?? `switch:${id}`;
    const inputId = ids?.hiddenInput ?? `switch:${id}:input`;
    const controlId = ids?.control ?? `switch:${id}:control`;
    const thumbId = ids?.thumb ?? `switch:${id}:thumb`;
    const labelId = ids?.label ?? `switch:${id}:label`;

    const state = api.checked ? "checked" : "unchecked";

    const sharedStateAttrs = {
        dir,
        "data-scope": "switch",
        "data-state": state,
        "data-disabled": dataAttr(api.disabled),
        "data-readonly": dataAttr(api.readOnly),
        "data-invalid": dataAttr(api.invalid),
        "data-required": dataAttr(api.required),
        "data-focus": dataAttr(api.focused),
        "data-focus-visible": dataAttr(api.focusVisible),
        "data-hover": dataAttr(api.hovered),
        "data-active": dataAttr(api.pressed),
    };

    return {
        ...api,

        getRootProps() {
            return normalize({
                ...sharedStateAttrs,
                "data-part": "root",
                id: rootId,
                htmlFor: inputId,
                onPointerDown(event: PointerEvent) {
                    if (api.disabled) return;
                    if (event.button !== 0 && event.pointerType === "mouse") {
                        return;
                    }
                    if (!tryClaimEvent(event)) return;
                    api.pressStart(
                        "pointer",
                        { x: event.clientX, y: event.clientY },
                        pointerKind(event.pointerType),
                        event.currentTarget,
                    );
                },
                onPointerMove(event: PointerEvent) {
                    if (api.disabled || event.pointerType === "touch") return;
                    api.hoverEnter(event.currentTarget);
                },
                onPointerLeave(event: PointerEvent) {
                    api.hoverExit(event.currentTarget);
                },
            });
        },

        getControlProps() {
            return normalize({
                ...sharedStateAttrs,
                "data-part": "control",
                id: controlId,
                "aria-hidden": true,
            });
        },

        getThumbProps() {
            return normalize({
                ...sharedStateAttrs,
                "data-part": "thumb",
                id: thumbId,
                "aria-hidden": true,
            });
        },

        getLabelProps() {
            return normalize({
                ...sharedStateAttrs,
                "data-part": "label",
                id: labelId,
            });
        },

        getHiddenInputProps() {
            return normalize({
                id: inputId,
                type: "checkbox",
                role: "switch",
                name,
                form,
                value: value !== undefined ? String(value) : undefined,
                disabled: api.disabled,
                required: api.required,
                defaultChecked: api.checked,
                "aria-label": label,
                "aria-invalid": api.invalid ? true : undefined,
                "aria-required": api.required ? true : undefined,
                "aria-readonly": api.readOnly ? true : undefined,
                onClick(event: MouseEvent) {
                    if (api.disabled || api.readOnly) {
                        event.preventDefault();
                        return;
                    }
                    if (!tryClaimEvent(event)) return;
                    api.click(event.detail, event.currentTarget);
                },
                onChange() {
                    if (api.disabled || api.readOnly) return;
                    api.toggleChecked();
                },
                onKeyDown(event: KeyboardEvent) {
                    if (api.disabled || event.repeat || event.key !== " ") {
                        return;
                    }
                    if (!tryClaimEvent(event)) return;
                    api.pressStart(
                        "keyboard",
                        "center",
                        "keyboard",
                        event.currentTarget,
                    );
                },
                onKeyUp(event: KeyboardEvent) {
                    if (event.key !== " ") return;
                    api.pressEnd(event.currentTarget, "keyboard");
                },
                onFocus(event: FocusEvent) {
                    if (event.target !== event.currentTarget) return;
                    const target =
                        event.currentTarget instanceof Element
                            ? event.currentTarget
                            : null;
                    api.focusIn(isFocusVisible(target), target);
                },
                onBlur(event: FocusEvent) {
                    if (event.target !== event.currentTarget) return;
                    api.blur(event.currentTarget);
                },
            });
        },
    };
}
