// Web DOM connector for the pure @pureform/machines/radio-group state machine.

import {
    dataAttr,
    isFocusVisible,
    pointerKind,
    tryClaimEvent,
} from "@pureform/fsm-web";
import * as radioGroup from "@pureform/machines/radio-group";

import type { WebNormalizeProps } from "./button";

const identityNormalize: WebNormalizeProps = (props) => props;
const recentClickValue = new WeakMap<radioGroup.Service, string>();

export interface RadioGroupWebApi extends radioGroup.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getItemProps: (
        item: radioGroup.ItemProps,
    ) => Record<string, unknown>;
    readonly getItemControlProps: (
        item: radioGroup.ItemProps,
    ) => Record<string, unknown>;
    readonly getItemHiddenInputProps: (
        item: radioGroup.ItemProps,
    ) => Record<string, unknown>;
}

/** Connects a running radio-group FSM service to Web DOM attribute/event props. */
export function connectRadioGroupWeb(
    service: radioGroup.Service,
    normalize: WebNormalizeProps = identityNormalize,
): RadioGroupWebApi {
    const api = radioGroup.createApi(service);
    const id = service.prop("id");
    const ids = service.prop("ids");
    const dir = service.prop("dir");
    const name = service.prop("name") ?? id;
    const form = service.prop("form");

    const rootId = ids?.root ?? `radio-group:${id}`;
    const itemId = (value: string) =>
        ids?.item?.(value) ?? `radio-group:${id}:radio:${value}`;
    const itemInputId = (value: string) =>
        ids?.itemHiddenInput?.(value) ??
        `radio-group:${id}:radio:input:${value}`;
    const itemControlId = (value: string) =>
        ids?.itemControl?.(value) ?? `radio-group:${id}:radio:control:${value}`;

    const itemAttrs = (item: radioGroup.ItemProps) => {
        const state = api.getItemState(item);
        return {
            state,
            attrs: {
                dir,
                "data-scope": "radio-group",
                "data-value": item.value,
                "data-state": state.checked ? "checked" : "unchecked",
                "data-disabled": dataAttr(state.disabled),
                "data-readonly": dataAttr(api.readOnly),
                "data-invalid": dataAttr(state.invalid),
                "data-focus": dataAttr(state.focused),
                "data-focus-visible": dataAttr(state.focusVisible),
                "data-hover": dataAttr(state.hovered),
                "data-active": dataAttr(state.active),
            },
        };
    };

    return {
        ...api,

        getRootProps() {
            return normalize({
                id: rootId,
                role: "radiogroup",
                dir,
                "data-scope": "radio-group",
                "data-part": "root",
                "data-orientation": api.orientation,
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                "data-invalid": dataAttr(api.invalid),
                "data-required": dataAttr(api.required),
                "aria-orientation": api.orientation,
                "aria-disabled": api.disabled ? true : undefined,
                "aria-readonly": api.readOnly ? true : undefined,
                "aria-invalid": api.invalid ? true : undefined,
                "aria-required": api.required ? true : undefined,
            });
        },

        getItemProps(item) {
            const { state, attrs } = itemAttrs(item);
            if (
                state.disabled &&
                (service.refs.get("pressValue") === item.value ||
                    service.refs.get("hoveredValue") === item.value ||
                    service.refs.get("focusedValue") === item.value)
            ) {
                queueMicrotask(() => {
                    api.itemDisable(item.value);
                });
            }
            return normalize({
                ...attrs,
                "data-part": "item",
                id: itemId(item.value),
                htmlFor: itemInputId(item.value),
                onPointerDown(event: PointerEvent) {
                    if (state.disabled) return;
                    if (event.button !== 0 && event.pointerType === "mouse") {
                        return;
                    }
                    if (!tryClaimEvent(event)) return;
                    api.itemPressStart(
                        item.value,
                        "pointer",
                        { x: event.clientX, y: event.clientY },
                        pointerKind(event.pointerType),
                        item.disabled,
                        event.currentTarget,
                    );
                },
                onPointerMove(event: PointerEvent) {
                    if (state.disabled || event.pointerType === "touch") return;
                    api.itemHoverEnter(
                        item.value,
                        item.disabled,
                        event.currentTarget,
                    );
                },
                onPointerLeave(event: PointerEvent) {
                    api.itemHoverExit(item.value, event.currentTarget);
                },
            });
        },

        getItemControlProps(item) {
            const { attrs } = itemAttrs(item);
            return normalize({
                ...attrs,
                "data-part": "item-control",
                id: itemControlId(item.value),
                "aria-hidden": true,
            });
        },

        getItemHiddenInputProps(item) {
            const state = api.getItemState(item);
            return normalize({
                id: itemInputId(item.value),
                type: "radio",
                name,
                form,
                value: item.value,
                checked: state.checked,
                disabled: state.disabled,
                required: api.required,
                "aria-invalid": state.invalid ? true : undefined,
                onClick(event: MouseEvent) {
                    if (state.disabled || api.readOnly) {
                        event.preventDefault();
                        return;
                    }
                    if (!tryClaimEvent(event)) return;
                    api.itemClick(
                        item.value,
                        item.disabled,
                        event.currentTarget,
                    );
                    recentClickValue.set(service, item.value);
                    queueMicrotask(() => {
                        if (recentClickValue.get(service) === item.value) {
                            recentClickValue.delete(service);
                        }
                    });
                    api.setValue(item.value);
                },
                onChange() {
                    if (state.disabled || api.readOnly) return;
                    if (recentClickValue.get(service) === item.value) {
                        recentClickValue.delete(service);
                        return;
                    }
                    api.setValue(item.value);
                },
                onKeyDown(event: KeyboardEvent) {
                    if (state.disabled || event.repeat || event.key !== " ") {
                        return;
                    }
                    if (!tryClaimEvent(event)) return;
                    api.itemPressStart(
                        item.value,
                        "keyboard",
                        "center",
                        "keyboard",
                        item.disabled,
                        event.currentTarget,
                    );
                },
                onKeyUp(event: KeyboardEvent) {
                    if (event.key !== " ") return;
                    api.itemPressEnd(
                        item.value,
                        event.currentTarget,
                        "keyboard",
                    );
                },
                onFocus(event: FocusEvent) {
                    if (event.target !== event.currentTarget) return;
                    const target =
                        event.currentTarget instanceof Element
                            ? event.currentTarget
                            : null;
                    api.itemFocus(
                        item.value,
                        isFocusVisible(target),
                        item.disabled,
                        target,
                    );
                },
                onBlur(event: FocusEvent) {
                    if (event.target !== event.currentTarget) return;
                    api.itemBlur(item.value, event.currentTarget);
                },
            });
        },
    };
}
