import type { Service } from "@pureform/fsm-core";

import type { ItemState, SelectApi, SelectSchema } from "./select.types";

/** Creates the platform-agnostic state and action API for a running select service. */
export function createSelectApi<T = unknown>(
    service: Service<SelectSchema<T>>,
): SelectApi<T> {
    const open = service.state.hasTag("open");
    const focused = service.state.matches("focused") || open;
    const disabled = service.computed("isDisabled");
    const readOnly = Boolean(service.prop("readOnly"));
    const invalid = Boolean(service.prop("invalid"));
    const required = Boolean(service.prop("required"));
    const multiple = service.prop("multiple");
    const value = service.context.get("value");
    const selectedItems = service.computed("selectedItems");
    const hasSelectedItems = service.computed("hasSelectedItems");
    const valueAsString = service.computed("valueAsString");
    const highlightedValue = service.context.get("highlightedValue");
    const highlightedItem = service.computed("highlightedItem");
    const collection = service.prop("collection");
    const currentPlacement = service.context.get("currentPlacement");
    const positionStyle = service.context.get("positionStyle");

    return {
        open,
        focused,
        empty: value.length === 0,
        disabled,
        readOnly,
        invalid,
        required,
        multiple,
        value,
        selectedItems,
        valueAsString,
        hasSelectedItems,
        highlightedValue,
        highlightedItem,
        collection,
        currentPlacement,
        positionStyle,

        getItemState({ item }): ItemState {
            const itemValue = collection.getItemValue(item) ?? "";
            return {
                value: itemValue,
                disabled: disabled || collection.getItemDisabled(item),
                selected: value.includes(itemValue),
                highlighted: highlightedValue === itemValue,
            };
        },

        setOpen(next: boolean) {
            if (next) {
                service.send({ type: "OPEN" });
            } else {
                service.send({ type: "CLOSE", restoreFocus: false });
            }
        },

        setValue(next: string[]) {
            service.send({ type: "VALUE.SET", value: next });
        },

        selectValue(itemValue: string) {
            service.send({ type: "VALUE.SELECT", value: itemValue });
        },

        selectAll() {
            service.send({ type: "VALUE.SELECT_ALL" });
        },

        clearValue(itemValue?: string) {
            service.send({ type: "VALUE.CLEAR", value: itemValue });
        },

        reposition(options) {
            service.send({ type: "POSITIONING.SET", options });
        },

        setHighlightedValue(next: string | null) {
            service.send({ type: "HIGHLIGHTED_VALUE.SET", value: next });
        },

        focus() {
            service.host.focus?.focus("trigger");
        },
    };
}
