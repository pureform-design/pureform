import type { Service } from "@pureform/fsm-core";

import type {
    ButtonGroupApi,
    ButtonGroupSchema,
    ItemProps,
    ItemState,
} from "./button-group.types";

/** Creates the platform-agnostic state and action API for a running button-group service. */
export function createButtonGroupApi(
    service: Service<ButtonGroupSchema>,
): ButtonGroupApi {
    const id = service.prop("id");
    const ids = service.prop("ids");
    const value = service.context.get("value");
    const disabled = service.prop("disabled");
    const multiple = service.prop("multiple");
    const deselectable = service.prop("deselectable");
    const orientation = service.prop("orientation");
    const rovingFocus = service.prop("rovingFocus");
    const loopFocus = service.prop("loopFocus");
    const isWithinToolbar = service.prop("isWithinToolbar");
    const focusedValue = disabled ? null : service.context.get("focusedValue");

    const getItemId = (itemValue: string): string =>
        ids?.item?.(itemValue) ?? `toggle-group:${id}:${itemValue}`;

    const getItemState = (item: ItemProps): ItemState => {
        const itemDisabled = disabled || Boolean(item.disabled);
        return {
            id: getItemId(item.value),
            pressed: value.includes(item.value),
            disabled: itemDisabled,
            focused: !itemDisabled && focusedValue === item.value,
        };
    };

    return {
        value,
        disabled,
        multiple,
        deselectable,
        orientation,
        rovingFocus,
        loopFocus,
        isWithinToolbar,
        focusedValue,

        setValue(next: string[]) {
            service.send({ type: "VALUE.SET", value: next });
        },

        toggleValue(itemValue: string, itemDisabled?: boolean) {
            service.send({
                type: "VALUE.TOGGLE",
                value: itemValue,
                disabled: itemDisabled,
            });
        },

        focusItem(itemValue: string) {
            service.send({ type: "ITEM.FOCUS", value: itemValue });
        },

        blurItem(itemValue?: string) {
            service.send({ type: "ITEM.BLUR", value: itemValue });
        },

        getItemState,
    };
}
