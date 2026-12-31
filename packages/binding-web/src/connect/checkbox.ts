// Web DOM connector for the pure @pureform/machines/checkbox state machine.

import {
    dataAttr,
    isFocusVisible,
    pointerKind,
    tryClaimEvent,
} from "@pureform/fsm-web";
import * as checkbox from "@pureform/machines/checkbox";

import type { WebNormalizeProps } from "./button";

const identityNormalize: WebNormalizeProps = (props) => props;

export interface CheckboxWebApi extends checkbox.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getControlProps: () => Record<string, unknown>;
    readonly getIndicatorProps: () => Record<string, unknown>;
    readonly getLabelProps: () => Record<string, unknown>;
    readonly getHiddenInputProps: () => Record<string, unknown>;
}

/** Connects a running checkbox FSM service to Web DOM attribute/event props. */
export function connectCheckboxWeb(
    service: checkbox.Service,
    normalize: WebNormalizeProps = identityNormalize,
): CheckboxWebApi {
    const api = checkbox.createApi(service);
    const id = service.prop("id");
    const ids = service.prop("ids");
    const dir = service.prop("dir");
    const name = service.prop("name");
    const form = service.prop("form");
    const value = service.prop("value");

    const rootId = ids?.root ?? `checkbox:${id}`;
    const inputId = ids?.hiddenInput ?? `checkbox:${id}:input`;
    const controlId = ids?.control ?? `checkbox:${id}:control`;
    const labelId = ids?.label ?? `checkbox:${id}:label`;

    const state = api.indeterminate
        ? "indeterminate"
        : api.checked
          ? "checked"
          : "unchecked";

    const sharedStateAttrs = {
        dir,
        "data-scope": "checkbox",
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

        getIndicatorProps() {
            return normalize({
                ...sharedStateAttrs,
                "data-part": "indicator",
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
                name,
                form,
                value,
                disabled: api.disabled,
                required: api.required,
                defaultChecked: api.checked,
                "aria-invalid": api.invalid ? true : undefined,
                "aria-required": api.required ? true : undefined,
                "aria-readonly": api.readOnly ? true : undefined,
                "aria-checked": api.indeterminate ? "mixed" : undefined,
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
                    api.pressEnd(event.currentTarget);
                },
                onFocus(event: FocusEvent) {
                    if (event.target !== event.currentTarget) return;
                    api.focusIn(
                        isFocusVisible(event.currentTarget as Element | null),
                        event.currentTarget,
                    );
                },
                onBlur(event: FocusEvent) {
                    if (event.target !== event.currentTarget) return;
                    api.blur(event.currentTarget);
                },
            });
        },
    };
}
