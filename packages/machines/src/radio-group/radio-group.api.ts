import type { Service } from "@pureform/fsm-core";

import type {
    ItemProps,
    ItemState,
    RadioGroupApi,
    RadioGroupSchema,
} from "./radio-group.types";

/** Creates the platform-agnostic state and action API for a running radio group service. */
export function createRadioGroupApi(
    service: Service<RadioGroupSchema>,
): RadioGroupApi {
    const disabled = service.computed("disabled");
    const readOnly = Boolean(service.prop("readOnly"));
    const invalid = Boolean(service.prop("invalid"));
    const required = Boolean(service.prop("required"));
    const orientation = service.prop("orientation");
    const value = service.context.get("value");
    const focusedValue = disabled ? null : service.context.get("focusedValue");
    const focusVisibleValue = disabled
        ? null
        : service.context.get("focusVisibleValue");
    const hoveredValue = disabled ? null : service.context.get("hoveredValue");
    const activeValue = disabled ? null : service.context.get("activeValue");

    const getItemState = (item: ItemProps): ItemState => {
        const itemDisabled = disabled || Boolean(item.disabled);
        const itemInvalid = invalid || Boolean(item.invalid);
        return {
            value: item.value,
            checked: value === item.value,
            disabled: itemDisabled,
            invalid: itemInvalid,
            focused: !itemDisabled && focusedValue === item.value,
            focusVisible: !itemDisabled && focusVisibleValue === item.value,
            hovered: !itemDisabled && hoveredValue === item.value,
            active: !itemDisabled && activeValue === item.value,
        };
    };

    return {
        value,
        disabled,
        readOnly,
        invalid,
        required,
        orientation,

        focus() {
            if (disabled || value === null) return;
            service.send({
                type: "ITEM.FOCUS",
                value,
                visible: true,
            });
        },

        setValue(next: string | null, isTrusted?: boolean) {
            service.send({ type: "SET_VALUE", value: next, isTrusted });
        },

        clearValue() {
            service.send({ type: "SET_VALUE", value: null });
        },

        getItemState,

        itemPressStart(
            itemValue,
            source,
            origin,
            pointer,
            itemDisabled,
            target,
        ) {
            service.send({
                type: "ITEM.PRESS.START",
                value: itemValue,
                disabled: itemDisabled,
                source,
                origin,
                pointer,
                target,
            });
        },

        itemPressEnd(itemValue, target, source) {
            service.send({
                type: "ITEM.PRESS.END",
                value: itemValue,
                source,
                target,
            });
        },

        itemPressCancel(itemValue, target) {
            service.send({
                type: "ITEM.PRESS.CANCEL",
                value: itemValue,
                target,
            });
        },

        itemHoverEnter(itemValue, itemDisabled, target) {
            service.send({
                type: "ITEM.HOVER.ENTER",
                value: itemValue,
                disabled: itemDisabled,
                target,
            });
        },

        itemHoverExit(itemValue, target) {
            service.send({ type: "ITEM.HOVER.EXIT", value: itemValue, target });
        },

        itemFocus(itemValue, visible, itemDisabled, target) {
            service.send({
                type: "ITEM.FOCUS",
                value: itemValue,
                visible,
                disabled: itemDisabled,
                target,
            });
        },

        itemBlur(itemValue, target) {
            service.send({ type: "ITEM.BLUR", value: itemValue, target });
        },

        itemClick(itemValue, itemDisabled, target) {
            service.send({
                type: "ITEM.CLICK",
                value: itemValue,
                disabled: itemDisabled,
                target,
            });
        },

        itemDisable(itemValue) {
            service.send({ type: "ITEM.DISABLE", value: itemValue });
        },
    };
}
