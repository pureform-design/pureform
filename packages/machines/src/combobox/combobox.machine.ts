// Pure, platform-agnostic combobox state machine on @pureform/fsm-core.
// Zero DOM globals, zero Zag imports. Supports controlled/uncontrolled open, value,
// inputValue, highlight, selectionBehavior ("replace" | "clear" | "preserve"),
// allowCustomValue, multiple, and per-item hover interaction sources.

import { createListCollection } from "@pureform/fsm-collections";
import { createMachine } from "@pureform/fsm-core";
import type { Params } from "@pureform/fsm-core";
import type { Placement } from "@pureform/fsm-host";

import type {
    ComboboxMachine,
    ComboboxSchema,
    InputValueChangeReason,
    OpenChangeReason,
} from "./combobox.types";

function sameStringArray(a: readonly string[], b: readonly string[]): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
        if (a[i] !== b[i]) return false;
    }
    return true;
}

function syncHover<T>(
    nextValue: string | null,
    params: Pick<Params<ComboboxSchema<T>>, "prop" | "refs">,
): void {
    const prevValue = params.refs.get("hoveredItemValue");
    if (prevValue === nextValue) return;
    const getSource = params.prop("itemInteractionSource");
    if (prevValue !== null) {
        getSource?.(prevValue)?.emit({ type: "hoverExit" });
    }
    params.refs.set("hoveredItemValue", nextValue);
    if (nextValue !== null) {
        getSource?.(nextValue)?.emit({ type: "hoverEnter" });
    }
}

function setInputWithReason<T>(
    nextInput: string,
    reason: InputValueChangeReason,
    params: Pick<Params<ComboboxSchema<T>>, "context" | "prop">,
): void {
    params.context.set("inputReason", reason);
    if (params.context.get("inputValue") === nextInput) {
        // Still notify onInputValueChange when user explicitly typed or script reset
        // if controlled inputValue matched; otherwise avoid redundant updates.
        return;
    }
    params.context.set("inputValue", nextInput);
}

function labelForValues<T>(
    values: readonly string[],
    params: Pick<Params<ComboboxSchema<T>>, "prop">,
): string {
    const collection = params.prop("collection");
    const first = values[0];
    if (first === undefined) return "";
    return collection.stringify(first) ?? "";
}

export const machine: ComboboxMachine = createMachine<ComboboxSchema>({
    props({ props }) {
        const multiple = Boolean(props.multiple);
        return {
            ...props,
            id: props.id ?? "combobox",
            dir: props.dir ?? "ltr",
            collection:
                props.collection ??
                createListCollection<unknown>({ items: [] }),
            defaultValue: props.defaultValue ?? [],
            defaultInputValue: props.defaultInputValue ?? "",
            defaultOpen: Boolean(props.defaultOpen),
            multiple,
            closeOnSelect: props.closeOnSelect ?? !multiple,
            loopFocus: props.loopFocus ?? true,
            allowCustomValue: Boolean(props.allowCustomValue),
            selectionBehavior: props.selectionBehavior ?? "replace",
            inputBehavior: props.inputBehavior ?? "none",
            autoFocus: Boolean(props.autoFocus),
            openOnClick: Boolean(props.openOnClick),
            openOnKeyPress: props.openOnKeyPress ?? true,
            alwaysSubmitOnEnter: Boolean(props.alwaysSubmitOnEnter),
            openOnChange: props.openOnChange ?? true,
            loading: Boolean(props.loading),
            disableLayer: Boolean(props.disableLayer),
            disabled: Boolean(props.disabled),
            invalid: Boolean(props.invalid),
            required: Boolean(props.required),
            readOnly: Boolean(props.readOnly),
            positioning: props.positioning ?? { placement: "bottom-start" },
        };
    },

    initialState({ prop }) {
        const open = prop("open") ?? prop("defaultOpen");
        return open ? "open" : "closed";
    },

    context({ bindable, prop }) {
        let pendingReason: InputValueChangeReason = "script";
        return {
            value: bindable<string[]>(() => ({
                defaultValue: prop("defaultValue"),
                value: prop("value"),
                isEqual: sameStringArray,
                onChange(value) {
                    const collection = prop("collection");
                    prop("onValueChange")?.({
                        value,
                        items: collection.findMany(value),
                    });
                },
            })),
            inputValue: bindable<string>(() => ({
                defaultValue: prop("defaultInputValue"),
                value: prop("inputValue"),
                onChange(inputValue) {
                    prop("onInputValueChange")?.({
                        inputValue,
                        reason: pendingReason,
                    });
                },
            })),
            highlightedValue: bindable<string | null>(() => ({
                defaultValue: prop("defaultHighlightedValue") ?? null,
                value: prop("highlightedValue"),
                onChange(highlightedValue) {
                    const collection = prop("collection");
                    prop("onHighlightChange")?.({
                        highlightedValue,
                        highlightedItem:
                            highlightedValue !== null
                                ? (collection.find(highlightedValue) ?? null)
                                : null,
                    });
                },
            })),
            currentPlacement: bindable<Placement>(() => ({
                defaultValue: prop("positioning").placement ?? "bottom-start",
            })),
            inputReason: bindable<InputValueChangeReason>(() => ({
                defaultValue: "script",
                onChange(next) {
                    pendingReason = next;
                },
            })),
            focused: bindable<boolean>(() => ({
                defaultValue: false,
            })),
        };
    },

    refs({ prop }) {
        const initialValue = prop("value") ?? prop("defaultValue");
        const collection = prop("collection");
        const resolvedLabel =
            initialValue.length > 0
                ? collection.stringifyMany(initialValue).join(", ")
                : "";
        const hasInitialItems =
            initialValue.length === 0 ||
            resolvedLabel.length > 0 ||
            prop("defaultInputValue").length > 0;
        return {
            hoveredItemValue: null,
            lastSelectedValueKey: hasInitialItems
                ? initialValue.join("\u0000")
                : "",
            lastSelectedLabel: resolvedLabel || prop("defaultInputValue"),
            userTypedSinceValueChange: false,
        };
    },

    watch({ track, prop, context, action }) {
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
            () => [prop("open")],
            () => {
                action(["toggleVisibility"]);
            },
        );
        track(
            () => [prop("disabled")],
            () => {
                action(["handleDisabledChange"]);
            },
        );
        track(
            () => [context.get("highlightedValue")],
            () => {
                action(["syncHighlightedHover"]);
            },
        );
        track(
            () => [prop("collection")],
            () => {
                action(["reconcileHighlight", "syncCollectionValueToInput"]);
            },
        );
        track(
            () => [context.get("value").join("\u0000")],
            () => {
                action(["syncValueToInput"]);
            },
        );
    },

    exit: ["clearHighlight"],

    on: {
        "PLACEMENT.SET": { actions: ["setCurrentPlacement"] },
        "POSITIONING.SET": { actions: ["setPositioning"] },
        "INPUT.FOCUS": { actions: ["setFocused"] },
        "INPUT_VALUE.SET": { actions: ["setInputValueDirect"] },
        "VALUE.SET": { actions: ["setValueDirect"] },
        "SELECTED_ITEMS.SYNC": { actions: ["syncSelectedItems"] },
        CLEAR: {
            guard: "isInteractive",
            actions: ["clearValue"],
        },
        "HIGHLIGHT.SET": { actions: ["setHighlightedValue"] },
    },

    states: {
        closed: {
            on: {
                "CONTROLLED.OPEN": { target: "open" },
                OPEN: [
                    {
                        guard: "isOpenControlled",
                        actions: ["invokeOnOpen"],
                    },
                    {
                        guard: "isInteractive",
                        target: "open",
                        actions: ["invokeOnOpen"],
                    },
                ],
                TOGGLE: [
                    {
                        guard: "isOpenControlled",
                        actions: ["invokeOnOpen"],
                    },
                    {
                        guard: "isInteractive",
                        target: "open",
                        actions: ["invokeOnOpen"],
                    },
                ],
                "INPUT.CHANGE": [
                    {
                        guard: "isInteractive",
                        actions: ["setInputValueFromChange"],
                    },
                ],
                "INPUT.BLUR": {
                    actions: ["handleBlur"],
                },
            },
        },

        open: {
            tags: ["open"],
            exit: ["clearHighlight"],
            on: {
                "CONTROLLED.CLOSE": { target: "closed" },
                CLOSE: [
                    {
                        guard: "isOpenControlled",
                        actions: ["invokeOnClose"],
                    },
                    {
                        target: "closed",
                        actions: ["invokeOnClose"],
                    },
                ],
                TOGGLE: [
                    {
                        guard: "isOpenControlled",
                        actions: ["invokeOnClose"],
                    },
                    {
                        target: "closed",
                        actions: ["invokeOnClose"],
                    },
                ],
                "INPUT.CHANGE": {
                    guard: "isInteractive",
                    actions: ["setInputValueFromChange"],
                },
                "INPUT.BLUR": [
                    {
                        guard: "hasLayerAndOpenControlled",
                        actions: ["handleBlur", "invokeOnBlurClose"],
                    },
                    {
                        guard: "hasLayer",
                        target: "closed",
                        actions: ["handleBlur", "invokeOnBlurClose"],
                    },
                    {
                        actions: ["handleBlur"],
                    },
                ],
                "ITEM.SELECT": {
                    guard: "isInteractive",
                    actions: ["selectItem"],
                },
                "ITEM.POINTER_MOVE": {
                    actions: ["setHighlightedValue"],
                },
                "ITEM.POINTER_LEAVE": {
                    actions: ["clearHighlight"],
                },
                "HIGHLIGHT.NEXT": { actions: ["highlightNext"] },
                "HIGHLIGHT.PREV": { actions: ["highlightPrev"] },
                "HIGHLIGHT.FIRST": { actions: ["highlightFirst"] },
                "HIGHLIGHT.LAST": { actions: ["highlightLast"] },
            },
        },
    },

    implementations: {
        guards: {
            isOpenControlled({ prop }) {
                return prop("open") !== undefined;
            },
            hasLayer({ prop }) {
                return !prop("disableLayer");
            },
            hasLayerAndOpenControlled({ prop }) {
                return !prop("disableLayer") && prop("open") !== undefined;
            },
            isInteractive({ prop }) {
                return !prop("disabled") && !prop("readOnly");
            },
        },

        actions: {
            invokeOnOpen({ prop, event }) {
                const reason: OpenChangeReason | undefined =
                    event.type === "OPEN" ? event.reason : undefined;
                prop("onOpenChange")?.({ open: true, reason });
            },

            invokeOnClose({ prop, event }) {
                const reason: OpenChangeReason | undefined =
                    event.type === "CLOSE" ? event.reason : undefined;
                prop("onOpenChange")?.({ open: false, reason });
            },
            invokeOnBlurClose({ prop }) {
                prop("onOpenChange")?.({
                    open: false,
                    reason: "interact-outside",
                });
            },

            clearHighlight(params) {
                if (params.context.get("highlightedValue") !== null) {
                    params.context.set("highlightedValue", null);
                }
                syncHover(null, params);
            },

            reconcileHighlight(params) {
                const { prop, context, state } = params;
                const collection = prop("collection");
                const current = context.get("highlightedValue");
                if (current !== null) {
                    const item = collection.find(current);
                    if (item == null || collection.getItemDisabled(item)) {
                        context.set("highlightedValue", null);
                        const accepted = context.get("highlightedValue");
                        if (state.hasTag("open")) syncHover(accepted, params);
                    }
                }
                const behavior = prop("inputBehavior");
                if (
                    (behavior === "autohighlight" ||
                        behavior === "autocomplete") &&
                    state.hasTag("open") &&
                    context.get("inputValue").length > 0 &&
                    context.get("highlightedValue") === null
                ) {
                    const first = collection.firstValue;
                    if (first !== null) {
                        context.set("highlightedValue", first);
                        syncHover(first, params);
                    }
                }
            },

            syncHighlightedHover(params) {
                if (params.state.hasTag("open")) {
                    syncHover(params.context.get("highlightedValue"), params);
                }
            },

            setHighlightedValue(params) {
                const { event, context, state } = params;
                const value =
                    event.type === "ITEM.POINTER_MOVE" ||
                    event.type === "HIGHLIGHT.SET"
                        ? event.value
                        : null;
                context.set("highlightedValue", value);
                if (state.hasTag("open")) {
                    syncHover(context.get("highlightedValue"), params);
                }
            },

            highlightNext(params) {
                const { prop, context, state } = params;
                const collection = prop("collection");
                const current = context.get("highlightedValue");
                let next =
                    current === null
                        ? collection.firstValue
                        : collection.getNextValue(current);
                if (next === null && prop("loopFocus")) {
                    next = collection.firstValue;
                }
                const target = next ?? current;
                context.set("highlightedValue", target);
                if (state.hasTag("open")) {
                    syncHover(context.get("highlightedValue"), params);
                }
                if (
                    prop("inputBehavior") === "autocomplete" &&
                    target !== null
                ) {
                    const label = collection.stringify(target);
                    if (label) setInputWithReason(label, "script", params);
                }
            },

            highlightPrev(params) {
                const { prop, context, state } = params;
                const collection = prop("collection");
                const current = context.get("highlightedValue");
                let prev =
                    current === null
                        ? collection.lastValue
                        : collection.getPreviousValue(current);
                if (prev === null && prop("loopFocus")) {
                    prev = collection.lastValue;
                }
                const target = prev ?? current;
                context.set("highlightedValue", target);
                if (state.hasTag("open")) {
                    syncHover(context.get("highlightedValue"), params);
                }
                if (
                    prop("inputBehavior") === "autocomplete" &&
                    target !== null
                ) {
                    const label = collection.stringify(target);
                    if (label) setInputWithReason(label, "script", params);
                }
            },

            highlightFirst(params) {
                const { prop, context, state } = params;
                const collection = prop("collection");
                const first = collection.firstValue;
                context.set("highlightedValue", first);
                if (state.hasTag("open")) {
                    syncHover(context.get("highlightedValue"), params);
                }
                if (
                    prop("inputBehavior") === "autocomplete" &&
                    first !== null
                ) {
                    const label = collection.stringify(first);
                    if (label) setInputWithReason(label, "script", params);
                }
            },

            highlightLast(params) {
                const { prop, context, state } = params;
                const collection = prop("collection");
                const last = collection.lastValue;
                context.set("highlightedValue", last);
                if (state.hasTag("open")) {
                    syncHover(context.get("highlightedValue"), params);
                }
                if (prop("inputBehavior") === "autocomplete" && last !== null) {
                    const label = collection.stringify(last);
                    if (label) setInputWithReason(label, "script", params);
                }
            },

            setInputValueFromChange(params) {
                const { event, prop, context, refs, state, send } = params;
                if (event.type !== "INPUT.CHANGE") return;
                refs.set("userTypedSinceValueChange", true);
                const behavior = prop("inputBehavior");
                const shouldAutoHighlight =
                    (behavior === "autohighlight" ||
                        behavior === "autocomplete") &&
                    event.value.length > 0;
                const nextHighlight = shouldAutoHighlight
                    ? prop("collection").firstValue
                    : null;
                if (context.get("highlightedValue") !== nextHighlight) {
                    context.set("highlightedValue", nextHighlight);
                }
                syncHover(state.hasTag("open") ? nextHighlight : null, params);
                setInputWithReason(event.value, "input-change", params);
                const openOnChange = prop("openOnChange");
                const shouldOpen =
                    typeof openOnChange === "function"
                        ? openOnChange({ inputValue: event.value })
                        : Boolean(openOnChange);
                if (
                    shouldOpen &&
                    !state.hasTag("open") &&
                    !prop("disableLayer")
                ) {
                    send({ type: "OPEN", reason: "input-change" });
                }
            },

            setInputValueDirect(params) {
                const { event } = params;
                if (event.type !== "INPUT_VALUE.SET") return;
                const reason: InputValueChangeReason =
                    event.reason ??
                    (event.src === "script" ? "script" : "script");
                setInputWithReason(event.value, reason, params);
            },

            setValueDirect(params) {
                const { event, context, refs } = params;
                if (event.type !== "VALUE.SET") return;
                refs.set("userTypedSinceValueChange", false);
                context.set("value", event.value);
                const accepted = context.get("value");
                refs.set("lastSelectedValueKey", accepted.join("\u0000"));
                const label = labelForValues(accepted, params);
                if (accepted.length === 0 || label.length > 0) {
                    refs.set("lastSelectedLabel", label);
                }
            },

            selectItem(params) {
                const { event, prop, context, refs, send } = params;
                if (event.type !== "ITEM.SELECT") return;
                const collection = prop("collection");
                const item = collection.find(event.value);
                if (item == null || collection.getItemDisabled(item)) {
                    return;
                }
                refs.set("userTypedSinceValueChange", false);

                const current = context.get("value");
                const multiple = prop("multiple");
                const nextValue = multiple
                    ? current.includes(event.value)
                        ? current.filter((v) => v !== event.value)
                        : [...current, event.value]
                    : [event.value];

                prop("onSelect")?.({
                    value: nextValue,
                    itemValue: event.value,
                });

                const valueControlled = prop("value") !== undefined;
                context.set("value", nextValue);

                const behavior = prop("selectionBehavior");
                if (behavior === "clear") {
                    refs.set("lastSelectedLabel", "");
                    setInputWithReason("", "item-select", params);
                } else if (behavior === "replace") {
                    const label = collection.stringify(event.value) ?? "";
                    refs.set("lastSelectedLabel", label);
                    setInputWithReason(label, "item-select", params);
                } else if (behavior === "preserve") {
                    // Under "preserve", only replace input text immediately when
                    // value is uncontrolled (so a rejected controlled value keeps
                    // the user's typed text). Controlled value changes sync in
                    // syncValueToInput once the owner updates the `value` prop.
                    if (!valueControlled) {
                        const label = collection.stringify(event.value) ?? "";
                        refs.set(
                            "lastSelectedValueKey",
                            nextValue.join("\u0000"),
                        );
                        refs.set("lastSelectedLabel", label);
                        setInputWithReason(label, "item-select", params);
                    }
                }

                if (prop("closeOnSelect") && !prop("disableLayer")) {
                    send({ type: "CLOSE", reason: "item-select" });
                }
            },

            syncValueToInput(params) {
                const { prop, context, refs } = params;
                const current = context.get("value");
                const key = current.join("\u0000");
                if (refs.get("lastSelectedValueKey") === key) return;

                refs.set("userTypedSinceValueChange", false);
                const label = labelForValues(current, params);
                // If items haven't loaded yet for a non-empty value, wait for the
                // collection update rather than locking in an empty label.
                if (current.length > 0 && label.length === 0) return;

                refs.set("lastSelectedValueKey", key);
                refs.set("lastSelectedLabel", label);

                const behavior = prop("selectionBehavior");
                if (behavior === "clear") return;
                if (behavior === "preserve" && current.length === 0) return;

                setInputWithReason(label, "item-select", params);
            },

            syncCollectionValueToInput(params) {
                const { prop, context, refs } = params;
                const current = context.get("value");
                const key = current.join("\u0000");
                if (refs.get("lastSelectedValueKey") === key) return;

                const label = labelForValues(current, params);
                if (current.length > 0 && label.length === 0) return;

                refs.set("lastSelectedValueKey", key);
                refs.set("lastSelectedLabel", label);

                // Do not clobber text the user is actively typing while async items arrive.
                if (refs.get("userTypedSinceValueChange")) return;

                const behavior = prop("selectionBehavior");
                if (behavior === "clear") return;
                if (behavior === "preserve" && current.length === 0) return;

                setInputWithReason(label, "item-select", params);
            },

            setFocused({ context }) {
                context.set("focused", true);
            },

            handleBlur(params) {
                const { prop, context, refs } = params;
                context.set("focused", false);
                if (prop("allowCustomValue")) return;
                const current = context.get("value");
                const resolved = labelForValues(current, params);
                const label =
                    current.length > 0 && resolved.length === 0
                        ? refs.get("lastSelectedLabel")
                        : resolved;
                if (resolved.length > 0) {
                    refs.set("lastSelectedLabel", resolved);
                }
                if (context.get("inputValue") !== label) {
                    setInputWithReason(label, "interact-outside", params);
                }
            },

            clearValue(params) {
                const { event, prop, context, refs } = params;
                if (event.type === "CLEAR" && event.value !== undefined) {
                    const next = context
                        .get("value")
                        .filter((v) => v !== event.value);
                    refs.set("lastSelectedValueKey", next.join("\u0000"));
                    const label = labelForValues(next, params);
                    refs.set("lastSelectedLabel", label);
                    context.set("value", next);
                    if (prop("selectionBehavior") !== "preserve") {
                        setInputWithReason(label, "clear-trigger", params);
                    }
                    return;
                }
                refs.set("lastSelectedValueKey", "");
                refs.set("lastSelectedLabel", "");
                context.set("value", []);
                setInputWithReason("", "clear-trigger", params);
            },

            syncSelectedItems(params) {
                const { prop, context, refs } = params;
                const current = context.get("value");
                const label = labelForValues(current, params);
                refs.set("lastSelectedValueKey", current.join("\u0000"));
                refs.set("lastSelectedLabel", label);
                refs.set("userTypedSinceValueChange", false);
                if (prop("selectionBehavior") !== "clear") {
                    setInputWithReason(label, "script", params);
                }
            },

            setCurrentPlacement({ context, event }) {
                if (event.type === "PLACEMENT.SET") {
                    context.set("currentPlacement", event.placement);
                }
            },

            setPositioning({ context, event }) {
                if (
                    event.type === "POSITIONING.SET" &&
                    event.options?.placement !== undefined
                ) {
                    context.set("currentPlacement", event.options.placement);
                }
            },

            toggleVisibility({ prop, state, send }) {
                const open = prop("open");
                if (open === undefined) return;
                const isOpen = state.hasTag("open");
                if (open && !isOpen) {
                    send({ type: "CONTROLLED.OPEN" });
                } else if (!open && isOpen) {
                    send({ type: "CONTROLLED.CLOSE" });
                }
            },

            handleDisabledChange(params) {
                const { prop, state, send } = params;
                if (!prop("disabled")) return;
                syncHover(null, params);
                if (state.hasTag("open") && prop("open") === undefined) {
                    send({ type: "CLOSE", restoreFocus: false });
                }
            },
        },
    },
});
