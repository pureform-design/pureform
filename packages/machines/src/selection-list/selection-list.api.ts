import type {
    SelectionListApi,
    SelectionListItemProps,
    SelectionListItemState,
    SelectionListService,
} from "./selection-list.types";

export function createSelectionListApi<T = unknown>(
    service: SelectionListService<T>,
): SelectionListApi<T> {
    const id = service.prop("id");
    const customIds = service.prop("ids");

    const ids: SelectionListApi<T>["ids"] = {
        root: customIds?.root ?? `listbox:${id}`,
        content: customIds?.content ?? `listbox:${id}:content`,
        label: customIds?.label ?? `listbox:${id}:label`,
        item: (value: string) =>
            customIds?.item?.(value) ?? `listbox:${id}:item:${value}`,
        itemGroup: (groupId: string) =>
            customIds?.itemGroup?.(groupId) ?? `listbox:${id}:group:${groupId}`,
        itemGroupLabel: (groupId: string) =>
            customIds?.itemGroupLabel?.(groupId) ??
            `listbox:${id}:group-label:${groupId}`,
    };

    const collection = service.prop("collection");
    const value = service.context.get("value");
    const highlightedValue = service.context.get("highlightedValue");
    const disabled = service.prop("disabled");

    return {
        empty: service.computed("empty"),
        hasSelectedItems: service.computed("hasSelectedItems"),
        valueAsString: service.computed("valueAsString"),
        focused: service.context.get("focused"),
        disabled,
        multiple: service.computed("multiple"),
        orientation: service.prop("orientation"),
        dir: service.prop("dir"),
        value,
        selectedItems: service.computed("selectedItems"),
        highlightedValue,
        highlightedItem: service.computed("highlightedItem"),
        collection,
        ids,

        setValue(next) {
            service.send({ type: "VALUE.SET", value: next });
        },
        clearValue(target) {
            service.send({ type: "VALUE.CLEAR", value: target });
        },
        selectValue(target) {
            service.send({ type: "ITEM.SELECT", value: target });
        },
        selectAll() {
            service.send({ type: "VALUE.SELECT_ALL" });
        },
        highlightValue(target) {
            service.send({ type: "HIGHLIGHT.SET", value: target });
        },
        highlightFirst() {
            service.send({ type: "HIGHLIGHT.FIRST" });
        },
        highlightLast() {
            service.send({ type: "HIGHLIGHT.LAST" });
        },
        highlightNext() {
            service.send({ type: "HIGHLIGHT.NEXT" });
        },
        highlightPrevious() {
            service.send({ type: "HIGHLIGHT.PREV" });
        },
        highlightNextRow() {
            service.send({ type: "HIGHLIGHT.NEXT_ROW" });
        },
        highlightPreviousRow() {
            service.send({ type: "HIGHLIGHT.PREV_ROW" });
        },
        clearHighlightedValue() {
            service.send({ type: "HIGHLIGHT.SET", value: null });
        },
        getItemState(props: SelectionListItemProps<T>): SelectionListItemState {
            const itemValue = collection.getItemValue(props.item) ?? "";
            const itemDisabled =
                disabled || collection.getItemDisabled(props.item);
            return {
                value: itemValue,
                disabled: itemDisabled,
                selected: value.includes(itemValue),
                highlighted: highlightedValue === itemValue,
            };
        },
    };
}
