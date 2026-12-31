import { isGridCollection } from "@pureform/fsm-collections";
import { createMachine } from "@pureform/fsm-core";

import type {
    SelectionListMachine,
    SelectionListSchema,
} from "./selection-list.types";

function arraysEqual(a: readonly string[], b: readonly string[]): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return false;
    }
    return true;
}

export const machine: SelectionListMachine = createMachine<SelectionListSchema>(
    {
        props({ props }) {
            const selectionMode = props.selectionMode ?? "single";
            return {
                ...props,
                id: props.id ?? "",
                collection: props.collection!,
                dir: props.dir ?? "ltr",
                selectionMode,
                deselectable: props.deselectable ?? selectionMode !== "single",
                loopFocus: props.loopFocus ?? false,
                disabled: props.disabled ?? false,
                orientation: props.orientation ?? "vertical",
                typeahead: props.typeahead ?? true,
                selectOnHighlight: props.selectOnHighlight ?? false,
                highlightOnHover: props.highlightOnHover ?? false,
                disallowSelectAll: props.disallowSelectAll ?? false,
            };
        },

        initialState() {
            return "idle";
        },

        context({ prop, bindable }) {
            return {
                value: bindable<readonly string[]>(() => ({
                    defaultValue: prop("defaultValue") ?? [],
                    value: prop("value"),
                    isEqual: arraysEqual,
                    onChange(next) {
                        const collection = prop("collection");
                        prop("onValueChange")?.({
                            value: [...next],
                            items: collection.findMany(next),
                        });
                    },
                })),
                highlightedValue: bindable<string | null>(() => ({
                    defaultValue: prop("defaultHighlightedValue") ?? null,
                    value: prop("highlightedValue"),
                    onChange(next) {
                        const collection = prop("collection");
                        prop("onHighlightChange")?.({
                            highlightedValue: next,
                            highlightedItem: collection.find(next),
                        });
                    },
                })),
                focused: bindable<boolean>(() => ({
                    defaultValue: false,
                })),
            };
        },

        computed: {
            empty({ context }) {
                return context.get("value").length === 0;
            },
            multiple({ prop }) {
                const mode = prop("selectionMode");
                return mode === "multiple" || mode === "extended";
            },
            hasSelectedItems({ context }) {
                return context.get("value").length > 0;
            },
            valueAsString({ context, prop }) {
                return prop("collection")
                    .stringifyMany(context.get("value"))
                    .join(", ");
            },
            selectedItems({ context, prop }) {
                return prop("collection").findMany(context.get("value"));
            },
            highlightedItem({ context, prop }) {
                return prop("collection").find(context.get("highlightedValue"));
            },
        },

        watch({ track, context, prop }) {
            track(
                () => [context.get("highlightedValue")],
                () => {
                    const highlightedValue = context.get("highlightedValue");
                    const scrollToIndexFn = prop("scrollToIndexFn");
                    if (highlightedValue === null || !scrollToIndexFn) return;
                    const index = prop("collection").indexOf(highlightedValue);
                    if (index >= 0) {
                        scrollToIndexFn({ index });
                    }
                },
            );
            track(
                () => [prop("collection")],
                () => {
                    const collection = prop("collection");
                    const current = context.get("highlightedValue");
                    if (current === null) return;
                    const item = collection.find(current);
                    if (item === null || collection.getItemDisabled(item)) {
                        context.set("highlightedValue", null);
                    }
                },
            );
        },

        states: {
            idle: {
                on: {
                    "CONTENT.FOCUS": {
                        guard: "isNotDisabled",
                        actions: ["setFocused", "highlightInitial"],
                    },
                    "CONTENT.BLUR": {
                        actions: ["clearFocused", "clearHighlight"],
                    },
                    "HIGHLIGHT.NEXT": {
                        guard: "isNotDisabled",
                        actions: ["highlightNext"],
                    },
                    "HIGHLIGHT.PREV": {
                        guard: "isNotDisabled",
                        actions: ["highlightPrev"],
                    },
                    "HIGHLIGHT.NEXT_ROW": {
                        guard: "isNotDisabled",
                        actions: ["highlightNextRow"],
                    },
                    "HIGHLIGHT.PREV_ROW": {
                        guard: "isNotDisabled",
                        actions: ["highlightPrevRow"],
                    },
                    "HIGHLIGHT.FIRST": {
                        guard: "isNotDisabled",
                        actions: ["highlightFirst"],
                    },
                    "HIGHLIGHT.LAST": {
                        guard: "isNotDisabled",
                        actions: ["highlightLast"],
                    },
                    "HIGHLIGHT.SET": {
                        guard: "isNotDisabled",
                        actions: ["setHighlight"],
                    },
                    "HIGHLIGHT.TYPEAHEAD": {
                        guard: "canTypeahead",
                        actions: ["highlightByTypeahead"],
                    },
                    "ITEM.SELECT": {
                        guard: "isNotDisabled",
                        actions: ["selectItem"],
                    },
                    "ITEM.CLICK": {
                        guard: "isNotDisabled",
                        actions: ["clickItem"],
                    },
                    "VALUE.SET": {
                        actions: ["setValue"],
                    },
                    "VALUE.CLEAR": {
                        actions: ["clearValue"],
                    },
                    "VALUE.SELECT_ALL": {
                        guard: "canSelectAll",
                        actions: ["selectAll"],
                    },
                },
            },
        },

        implementations: {
            guards: {
                isNotDisabled({ prop }) {
                    return !prop("disabled");
                },
                canTypeahead({ prop }) {
                    return !prop("disabled") && prop("typeahead");
                },
                canSelectAll({ prop, computed }) {
                    return (
                        !prop("disabled") &&
                        computed("multiple") &&
                        !prop("disallowSelectAll")
                    );
                },
            },

            actions: {
                setFocused({ context }) {
                    context.set("focused", true);
                },
                clearFocused({ context }) {
                    context.set("focused", false);
                },
                clearHighlight({ context }) {
                    context.set("highlightedValue", null);
                },
                highlightInitial({ context, prop }) {
                    const collection = prop("collection");
                    const current = context.get("highlightedValue");
                    if (
                        current !== null &&
                        collection.has(current) &&
                        !collection.getItemDisabled(collection.find(current))
                    ) {
                        selectHighlightedTarget(context, prop, current);
                        return;
                    }
                    const selected = context
                        .get("value")
                        .find(
                            (v) =>
                                collection.has(v) &&
                                !collection.getItemDisabled(collection.find(v)),
                        );
                    const target = selected ?? collection.firstValue;
                    context.set("highlightedValue", target);
                    if (target !== null) {
                        selectHighlightedTarget(context, prop, target);
                    }
                },
                highlightNext({ context, prop }) {
                    const collection = prop("collection");
                    const current = context.get("highlightedValue");
                    let next = collection.getNextValue(current);
                    if (next === null && prop("loopFocus")) {
                        next = collection.firstValue;
                    }
                    if (next !== null) {
                        context.set("highlightedValue", next);
                        selectHighlightedTarget(context, prop, next);
                    }
                },
                highlightPrev({ context, prop }) {
                    const collection = prop("collection");
                    const current = context.get("highlightedValue");
                    let prev = collection.getPreviousValue(current);
                    if (prev === null && prop("loopFocus")) {
                        prev = collection.lastValue;
                    }
                    if (prev !== null) {
                        context.set("highlightedValue", prev);
                        selectHighlightedTarget(context, prop, prev);
                    }
                },
                highlightNextRow({ context, prop }) {
                    const collection = prop("collection");
                    const current = context.get("highlightedValue");
                    const next = isGridCollection(collection)
                        ? collection.getNextRowValue(current, prop("loopFocus"))
                        : (collection.getNextValue(current) ??
                          (prop("loopFocus") ? collection.firstValue : null));
                    if (next !== null) {
                        context.set("highlightedValue", next);
                        selectHighlightedTarget(context, prop, next);
                    }
                },
                highlightPrevRow({ context, prop }) {
                    const collection = prop("collection");
                    const current = context.get("highlightedValue");
                    const prev = isGridCollection(collection)
                        ? collection.getPreviousRowValue(
                              current,
                              prop("loopFocus"),
                          )
                        : (collection.getPreviousValue(current) ??
                          (prop("loopFocus") ? collection.lastValue : null));
                    if (prev !== null) {
                        context.set("highlightedValue", prev);
                        selectHighlightedTarget(context, prop, prev);
                    }
                },
                highlightFirst({ context, prop }) {
                    const first = prop("collection").firstValue;
                    if (first !== null) {
                        context.set("highlightedValue", first);
                        selectHighlightedTarget(context, prop, first);
                    }
                },
                highlightLast({ context, prop }) {
                    const last = prop("collection").lastValue;
                    if (last !== null) {
                        context.set("highlightedValue", last);
                        selectHighlightedTarget(context, prop, last);
                    }
                },
                setHighlight({ context, event, prop }) {
                    if (event.type !== "HIGHLIGHT.SET") return;
                    if (event.value === null) {
                        context.set("highlightedValue", null);
                        return;
                    }
                    const collection = prop("collection");
                    const item = collection.find(event.value);
                    if (item === null || collection.getItemDisabled(item)) {
                        return;
                    }
                    context.set("highlightedValue", event.value);
                    selectHighlightedTarget(context, prop, event.value);
                },
                highlightByTypeahead({ context, event, prop }) {
                    if (event.type !== "HIGHLIGHT.TYPEAHEAD") return;
                    const match = prop("collection").getByTypeahead(
                        event.query,
                        context.get("highlightedValue"),
                    );
                    if (match !== null) {
                        context.set("highlightedValue", match);
                        selectHighlightedTarget(context, prop, match);
                    }
                },
                selectItem({ context, event, prop }) {
                    if (event.type !== "ITEM.SELECT") return;
                    const replace =
                        event.replace ?? prop("selectionMode") === "extended";
                    applySelect(context, prop, event.value, replace);
                },
                clickItem({ context, event, prop }) {
                    if (event.type !== "ITEM.CLICK") return;
                    const collection = prop("collection");
                    const item = collection.find(event.value);
                    if (item === null || collection.getItemDisabled(item)) {
                        return;
                    }
                    const prevHighlighted = context.get("highlightedValue");
                    if (context.get("focused")) {
                        context.set("highlightedValue", event.value);
                    }
                    const mode = prop("selectionMode");
                    if (mode === "extended") {
                        if (event.shiftKey) {
                            const current = context.get("value");
                            const anchor =
                                prevHighlighted ??
                                current[current.length - 1] ??
                                collection.firstValue;
                            const range =
                                anchor !== null
                                    ? selectRange(
                                          collection,
                                          anchor,
                                          event.value,
                                      )
                                    : [event.value];
                            context.set("value", range);
                            prop("onSelect")?.({
                                value: event.value,
                                item: collection.find(event.value),
                            });
                            return;
                        }
                        if (event.ctrlKey || event.metaKey) {
                            applySelect(context, prop, event.value, false);
                            return;
                        }
                        applySelect(context, prop, event.value, true);
                        return;
                    }
                    applySelect(context, prop, event.value, false);
                },
                setValue({ context, event }) {
                    if (event.type !== "VALUE.SET") return;
                    context.set("value", [...event.value]);
                },
                clearValue({ context, event }) {
                    if (
                        event.type === "VALUE.CLEAR" &&
                        event.value !== undefined
                    ) {
                        context.set(
                            "value",
                            context
                                .get("value")
                                .filter((entry) => entry !== event.value),
                        );
                        return;
                    }
                    context.set("value", []);
                },
                selectAll({ context, prop }) {
                    const collection = prop("collection");
                    const merged = [...context.get("value")];
                    const seen = new Set(merged);
                    for (const item of collection.items) {
                        if (!collection.getItemDisabled(item)) {
                            const val = collection.getItemValue(item);
                            if (val !== null && !seen.has(val)) {
                                seen.add(val);
                                merged.push(val);
                            }
                        }
                    }
                    context.set("value", merged);
                },
            },
        },
    },
);

function selectHighlightedTarget<T>(
    context: {
        set(key: "value", val: readonly string[]): void;
    },
    prop: {
        (key: "collection"): SelectionListSchema<T>["props"]["collection"];
        (key: "selectOnHighlight"): boolean;
        (
            key: "selectionMode",
        ): SelectionListSchema<T>["props"]["selectionMode"];
        (key: "onSelect"): SelectionListSchema<T>["props"]["onSelect"];
    },
    target: string,
): void {
    if (!prop("selectOnHighlight")) return;
    if (prop("selectionMode") === "none") return;
    const collection = prop("collection");
    const item = collection.find(target);
    if (item === null || collection.getItemDisabled(item)) return;
    context.set("value", [target]);
    prop("onSelect")?.({ value: target, item });
}

function applySelect(
    context: {
        get(key: "value"): readonly string[];
        set(key: "value", val: readonly string[]): void;
    },
    prop: {
        (key: "collection"): SelectionListSchema["props"]["collection"];
        (key: "selectionMode"): SelectionListSchema["props"]["selectionMode"];
        (key: "deselectable"): boolean;
        (key: "onSelect"): SelectionListSchema["props"]["onSelect"];
    },
    target: string,
    replace: boolean,
): void {
    const mode = prop("selectionMode");
    if (mode === "none") return;
    const collection = prop("collection");
    const item = collection.find(target);
    if (item === null || collection.getItemDisabled(item)) return;

    const current = context.get("value");
    const alreadySelected = current.includes(target);

    if (mode === "single") {
        if (alreadySelected && prop("deselectable")) {
            context.set("value", []);
        } else {
            if (!alreadySelected || current.length !== 1) {
                context.set("value", [target]);
            }
            prop("onSelect")?.({ value: target, item });
        }
        return;
    }

    if (replace) {
        if (!alreadySelected || current.length !== 1) {
            context.set("value", [target]);
        }
        prop("onSelect")?.({ value: target, item });
        return;
    }

    if (alreadySelected) {
        context.set(
            "value",
            current.filter((v) => v !== target),
        );
    } else {
        context.set("value", [...current, target]);
        prop("onSelect")?.({ value: target, item });
    }
}

function selectRange<T>(
    collection: SelectionListSchema<T>["props"]["collection"],
    anchor: string,
    target: string,
): string[] {
    const enabledValues: string[] = [];
    for (const item of collection.items) {
        if (!collection.getItemDisabled(item)) {
            const val = collection.getItemValue(item);
            if (val !== null) enabledValues.push(val);
        }
    }
    const startIdx = enabledValues.indexOf(anchor);
    const endIdx = enabledValues.indexOf(target);
    if (startIdx === -1 || endIdx === -1) {
        return [target];
    }
    const lo = Math.min(startIdx, endIdx);
    const hi = Math.max(startIdx, endIdx);
    return enabledValues.slice(lo, hi + 1);
}
