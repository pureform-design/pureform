import type {
    ComboboxApi,
    ComboboxItemProps,
    ComboboxService,
} from "./combobox.types";

/** Creates the platform-agnostic combobox semantic API from a running combobox service. */
export function createApi<T = unknown>(
    service: ComboboxService<T>,
): ComboboxApi<T> {
    const id = service.prop("id");
    const ids = service.prop("ids");
    const collection = service.prop("collection");
    const disabled = service.prop("disabled");
    const open = service.state.hasTag("open");
    const value = service.context.get("value");
    const inputValue = service.context.get("inputValue");
    const highlightedValue = service.context.get("highlightedValue");
    const currentPlacement = service.context.get("currentPlacement");
    const selectedItems = collection.findMany(value);
    const highlightedItem =
        highlightedValue !== null
            ? (collection.find(highlightedValue) ?? null)
            : null;

    return {
        open,
        focused: service.context.get("focused"),
        loading: service.prop("loading"),
        multiple: service.prop("multiple"),
        hasSelectedItems: value.length > 0,
        collection,
        value,
        valueAsString: collection.stringifyMany(value).join(", "),
        selectedItems,
        inputValue,
        highlightedValue,
        highlightedItem,
        currentPlacement,
        disabled,
        readOnly: service.prop("readOnly"),
        invalid: service.prop("invalid"),
        required: service.prop("required"),
        dir: service.prop("dir"),
        rootId: ids?.root ?? `combobox:${id}`,
        labelId: ids?.label ?? `combobox:${id}:label`,
        controlId: ids?.control ?? `combobox:${id}:control`,
        inputId: ids?.input ?? `combobox:${id}:input`,
        triggerId: ids?.trigger ?? `combobox:${id}:trigger`,
        clearTriggerId: ids?.clearTrigger ?? `combobox:${id}:clear-trigger`,
        positionerId: ids?.positioner ?? `combobox:${id}:popper`,
        contentId: ids?.content ?? `combobox:${id}:content`,
        listId: ids?.list ?? `combobox:${id}:list`,
        itemId: (val: string) =>
            ids?.item?.(val) ?? `combobox:${id}:option:${val}`,
        itemGroupId: (groupId: string) =>
            ids?.itemGroup?.(groupId) ?? `combobox:${id}:optgroup:${groupId}`,
        itemGroupLabelId: (groupId: string) =>
            ids?.itemGroupLabel?.(groupId) ??
            `combobox:${id}:optgroup-label:${groupId}`,

        setOpen(nextOpen, reason) {
            if (nextOpen) {
                service.send({ type: "OPEN", reason: reason ?? "script" });
            } else {
                service.send({ type: "CLOSE", reason: reason ?? "script" });
            }
        },

        setValue(nextValue) {
            service.send({ type: "VALUE.SET", value: nextValue });
        },

        selectValue(itemValue) {
            service.send({ type: "ITEM.SELECT", value: itemValue });
        },

        clearValue(itemValue) {
            service.send({ type: "CLEAR", value: itemValue });
        },

        syncSelectedItems() {
            service.send({ type: "SELECTED_ITEMS.SYNC" });
        },

        reposition(options) {
            service.send({ type: "POSITIONING.SET", options });
        },

        setInputValue(nextInput, reason) {
            service.send({
                type: "INPUT_VALUE.SET",
                value: nextInput,
                reason: reason ?? "script",
            });
        },

        setHighlightedValue(nextHighlight) {
            service.send({ type: "HIGHLIGHT.SET", value: nextHighlight });
        },

        getItemState(props: ComboboxItemProps<T>) {
            const itemValue = collection.getItemValue(props.item) ?? "";
            return {
                value: itemValue,
                disabled: disabled || collection.getItemDisabled(props.item),
                selected: value.includes(itemValue),
                highlighted: highlightedValue === itemValue,
            };
        },
    };
}
