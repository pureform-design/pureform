import { createMachine } from "@pureform/fsm-core";

import type {
    ResolvedTagsInputProps,
    TagsInputMachine,
    TagsInputSchema,
} from "./tags-input.types";

function arraysEqual(a: readonly string[], b: readonly string[]): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return false;
    }
    return true;
}

export function tagId(
    props: Pick<ResolvedTagsInputProps, "id" | "ids">,
    value: string,
    index: number,
): string {
    return (
        props.ids?.item?.({ value, index }) ??
        `tags-input:${props.id}:tag:${value}:${index}`
    );
}

function indexOfTagId(
    props: Pick<ResolvedTagsInputProps, "id" | "ids">,
    values: readonly string[],
    id: string | null,
): number {
    if (id === null) return -1;
    for (let i = 0; i < values.length; i++) {
        if (tagId(props, values[i]!, i) === id) return i;
    }
    return -1;
}

function tryAddTag(
    raw: string,
    current: readonly string[],
    props: {
        readonly max: number;
        readonly allowOverflow: boolean;
        readonly allowDuplicates: boolean;
        readonly sanitizeValue: ResolvedTagsInputProps["sanitizeValue"];
        readonly validate: ResolvedTagsInputProps["validate"];
        readonly onValueInvalid: ResolvedTagsInputProps["onValueInvalid"];
    },
): string[] | null {
    const sanitized = props.sanitizeValue
        ? props.sanitizeValue(raw)
        : raw.trim();
    if (!sanitized) return null;
    if (!props.allowOverflow && current.length >= props.max) {
        props.onValueInvalid?.({ reason: "rangeOverflow" });
        return null;
    }
    if (!props.allowDuplicates && current.includes(sanitized)) {
        props.onValueInvalid?.({ reason: "invalidTag" });
        return null;
    }
    if (
        props.validate &&
        !props.validate({ inputValue: sanitized, value: current })
    ) {
        props.onValueInvalid?.({ reason: "invalidTag" });
        return null;
    }
    return [...current, sanitized];
}

function splitByDelimiter(
    text: string,
    delimiter: string | RegExp | null,
): string[] | null {
    if (delimiter === null || delimiter === "") return null;
    if (typeof delimiter === "string") {
        if (!text.includes(delimiter)) return null;
        return text.split(delimiter);
    }
    if (text.search(delimiter) === -1) return null;
    return text.split(delimiter);
}

export const machine: TagsInputMachine = createMachine<TagsInputSchema>({
    props({ props }) {
        return {
            ...props,
            id: props.id ?? "",
            dir: props.dir ?? "ltr",
            disabled: props.disabled ?? false,
            invalid: props.invalid ?? false,
            required: props.required ?? false,
            readOnly: props.readOnly ?? false,
            editable: props.editable ?? false,
            autoFocus: props.autoFocus ?? false,
            allowOverflow: props.allowOverflow ?? false,
            max: props.max ?? Number.POSITIVE_INFINITY,
            delimiter: props.delimiter === undefined ? "," : props.delimiter,
            addOnPaste: props.addOnPaste ?? false,
            allowDuplicates: props.allowDuplicates ?? false,
        };
    },

    initialState() {
        return "idle";
    },

    refs({ prop }) {
        return {
            initialValue: [...(prop("value") ?? prop("defaultValue") ?? [])],
        };
    },

    context({ prop, bindable }) {
        return {
            value: bindable<readonly string[]>(() => ({
                defaultValue: prop("defaultValue") ?? [],
                value: prop("value"),
                isEqual: arraysEqual,
                onChange(next) {
                    prop("onValueChange")?.({ value: [...next] });
                },
            })),
            inputValue: bindable<string>(() => ({
                defaultValue: prop("defaultInputValue") ?? "",
                value: prop("inputValue"),
                onChange(next) {
                    prop("onInputValueChange")?.({ inputValue: next });
                },
            })),
            highlightedTagId: bindable<string | null>(() => ({
                defaultValue: null,
                onChange(next) {
                    prop("onHighlightChange")?.({ highlightedValue: next });
                },
            })),
            editedTagId: bindable<string | null>(() => ({
                defaultValue: null,
            })),
            editedTagValue: bindable<string>(() => ({
                defaultValue: "",
            })),
            focused: bindable<boolean>(() => ({
                defaultValue: false,
            })),
            fieldsetDisabled: bindable<boolean>(() => ({
                defaultValue: false,
            })),
        };
    },

    watch({ context, prop, send, state, track }) {
        track(
            () => [context.get("value")],
            () => {
                const highlighted = context.get("highlightedTagId");
                if (highlighted === null) return;
                const values = context.get("value");
                if (
                    indexOfTagId(
                        { id: prop("id"), ids: prop("ids") },
                        values,
                        highlighted,
                    ) === -1
                ) {
                    context.set("highlightedTagId", null);
                    if (state.matches("navigating:tag")) {
                        send({ type: "HIGHLIGHT.RECONCILE" });
                    }
                }
            },
        );
    },

    computed: {
        count({ context }) {
            return context.get("value").length;
        },
        empty({ context }) {
            return context.get("value").length === 0;
        },
        isAtMax({ context, prop }) {
            return context.get("value").length >= prop("max");
        },
        valueAsString({ context }) {
            return context.get("value").join(", ");
        },
    },

    on: {
        "VALUE.ADD": {
            guard: "isInteractive",
            actions: ["addExplicitValue"],
        },
        "VALUE.SET": {
            actions: ["setValue"],
        },
        "VALUE.UPDATE": {
            guard: "isInteractive",
            actions: ["updateValueAtIndex"],
        },
        "VALUE.CLEAR": {
            guard: "isInteractive",
            actions: ["clearValues"],
        },
        "INPUT.SET": {
            actions: ["setInputValue"],
        },
        "INPUT.CLEAR": {
            actions: ["clearInput"],
        },
        "TAG.DELETE": {
            guard: "isInteractive",
            actions: ["deleteTagAtIndex"],
        },
        "FIELDSET.DISABLED_CHANGE": {
            actions: ["setFieldsetDisabled"],
        },
        "FORM.RESET": {
            actions: ["resetValue"],
        },
    },

    states: {
        idle: {
            on: {
                "INPUT.FOCUS": {
                    guard: "isNotDisabled",
                    target: "focused:input",
                    actions: ["setFocused"],
                },
                "TAG.CLICK": {
                    guard: "isNotDisabled",
                    target: "navigating:tag",
                    actions: ["setFocused", "highlightClickedTag"],
                },
                "TAG.DBLCLICK": {
                    guard: "canEditTag",
                    target: "editing:tag",
                    actions: ["setFocused", "startEditingTag"],
                },
            },
        },

        "focused:input": {
            on: {
                "ROOT.BLUR": {
                    target: "idle",
                    actions: ["handleBlurBehavior", "clearFocused"],
                },
                "INPUT.CHANGE": {
                    guard: "isInteractive",
                    actions: ["handleInputChange"],
                },
                "INPUT.ENTER": {
                    guard: "isInteractive",
                    actions: ["commitInputValue"],
                },
                "INPUT.PASTE": {
                    guard: "isInteractive",
                    actions: ["handlePaste"],
                },
                "INPUT.BACKSPACE": {
                    guard: "hasValuesAndEmptyInput",
                    target: "navigating:tag",
                    actions: ["highlightLastTag"],
                },
                "INPUT.ARROW_LEFT": {
                    guard: "hasValuesAndEmptyInput",
                    target: "navigating:tag",
                    actions: ["highlightLastTag"],
                },
                "TAG.CLICK": {
                    target: "navigating:tag",
                    actions: ["highlightClickedTag"],
                },
                "TAG.DBLCLICK": {
                    guard: "canEditTag",
                    target: "editing:tag",
                    actions: ["startEditingTag"],
                },
            },
        },

        "navigating:tag": {
            on: {
                "ROOT.BLUR": {
                    target: "idle",
                    actions: ["clearHighlightedTag", "clearFocused"],
                },
                "INPUT.FOCUS": {
                    target: "focused:input",
                    actions: ["clearHighlightedTag"],
                },
                "INPUT.CHANGE": {
                    guard: "isInteractive",
                    target: "focused:input",
                    actions: ["clearHighlightedTag", "handleInputChange"],
                },
                "INPUT.ESCAPE": {
                    target: "focused:input",
                    actions: ["clearHighlightedTag"],
                },
                "HIGHLIGHT.RECONCILE": {
                    guard: "hasNoHighlightedTag",
                    target: "focused:input",
                },
                "INPUT.BACKSPACE": [
                    {
                        guard: "isInteractive",
                        actions: ["deleteHighlightedTag"],
                    },
                ],
                "INPUT.DELETE": [
                    {
                        guard: "isInteractive",
                        actions: ["deleteHighlightedTag"],
                    },
                ],
                "INPUT.ARROW_LEFT": {
                    actions: ["highlightPrevTag"],
                },
                "INPUT.ARROW_RIGHT": [
                    {
                        guard: "isLastTagHighlighted",
                        target: "focused:input",
                        actions: ["clearHighlightedTag"],
                    },
                    {
                        actions: ["highlightNextTag"],
                    },
                ],
                "INPUT.HOME": {
                    actions: ["highlightFirstTag"],
                },
                "INPUT.END": {
                    target: "focused:input",
                    actions: ["clearHighlightedTag"],
                },
                "INPUT.ENTER": {
                    guard: "canEditHighlightedTag",
                    target: "editing:tag",
                    actions: ["startEditingHighlightedTag"],
                },
                "TAG.CLICK": {
                    actions: ["highlightClickedTag"],
                },
                "TAG.DBLCLICK": {
                    guard: "canEditTag",
                    target: "editing:tag",
                    actions: ["startEditingTag"],
                },
            },
        },

        "editing:tag": {
            on: {
                "ROOT.BLUR": {
                    target: "idle",
                    actions: [
                        "commitEditedTag",
                        "clearHighlightedTag",
                        "clearFocused",
                    ],
                },
                "TAG.INPUT.CHANGE": {
                    actions: ["setEditedTagValue"],
                },
                "TAG.INPUT.COMMIT": {
                    target: "focused:input",
                    actions: ["commitEditedTag", "clearHighlightedTag"],
                },
                "TAG.INPUT.CANCEL": {
                    target: "navigating:tag",
                    actions: ["cancelEditedTag"],
                },
            },
        },
    },

    implementations: {
        guards: {
            isNotDisabled({ prop, context }) {
                return !prop("disabled") && !context.get("fieldsetDisabled");
            },
            isInteractive({ prop, context }) {
                return (
                    !prop("disabled") &&
                    !context.get("fieldsetDisabled") &&
                    !prop("readOnly")
                );
            },
            hasValuesAndEmptyInput({ context }) {
                return (
                    context.get("value").length > 0 &&
                    context.get("inputValue") === ""
                );
            },
            isLastTagHighlighted({ context, prop }) {
                const values = context.get("value");
                const idx = indexOfTagId(
                    { id: prop("id"), ids: prop("ids") },
                    values,
                    context.get("highlightedTagId"),
                );
                return idx === -1 || idx >= values.length - 1;
            },
            hasNoHighlightedTag({ context }) {
                return context.get("highlightedTagId") === null;
            },
            canEditTag({ prop, context }) {
                return (
                    !prop("disabled") &&
                    !context.get("fieldsetDisabled") &&
                    !prop("readOnly") &&
                    prop("editable")
                );
            },
            canEditHighlightedTag({ context, prop }) {
                return (
                    !prop("disabled") &&
                    !context.get("fieldsetDisabled") &&
                    !prop("readOnly") &&
                    prop("editable") &&
                    context.get("highlightedTagId") !== null
                );
            },
        },

        actions: {
            setFocused({ context }) {
                context.set("focused", true);
            },
            clearFocused({ context }) {
                context.set("focused", false);
                context.set("highlightedTagId", null);
                context.set("editedTagId", null);
                context.set("editedTagValue", "");
            },
            clearHighlightedTag({ context }) {
                context.set("highlightedTagId", null);
            },
            clearInput({ context }) {
                context.set("inputValue", "");
            },
            handleBlurBehavior({ context, prop }) {
                const behavior = prop("blurBehavior");
                if (behavior === "clear") {
                    context.set("inputValue", "");
                } else if (behavior === "add") {
                    const next = tryAddTag(
                        context.get("inputValue"),
                        context.get("value"),
                        {
                            max: prop("max"),
                            allowOverflow: prop("allowOverflow"),
                            allowDuplicates: prop("allowDuplicates"),
                            sanitizeValue: prop("sanitizeValue"),
                            validate: prop("validate"),
                            onValueInvalid: prop("onValueInvalid"),
                        },
                    );
                    if (next) {
                        context.set("value", next);
                        context.set("inputValue", "");
                    }
                }
            },
            handleInputChange({ context, event, prop }) {
                if (event.type !== "INPUT.CHANGE") return;
                const delimiter = prop("delimiter");
                const parts = splitByDelimiter(event.value, delimiter);
                if (!parts) {
                    context.set("inputValue", event.value);
                    return;
                }
                const trailing = parts.pop() ?? "";
                let current = [...context.get("value")];
                const rejected: string[] = [];
                for (const part of parts) {
                    const next = tryAddTag(part, current, {
                        max: prop("max"),
                        allowOverflow: prop("allowOverflow"),
                        allowDuplicates: prop("allowDuplicates"),
                        sanitizeValue: prop("sanitizeValue"),
                        validate: prop("validate"),
                        onValueInvalid: prop("onValueInvalid"),
                    });
                    if (next) {
                        current = next;
                    } else if (part.trim().length > 0) {
                        rejected.push(part);
                    }
                }
                context.set("value", current);
                const nextInput =
                    rejected.length > 0
                        ? trailing
                            ? `${rejected.join(" ")} ${trailing}`
                            : rejected.join(" ")
                        : trailing;
                context.set("inputValue", nextInput);
            },
            commitInputValue({ context, prop }) {
                const next = tryAddTag(
                    context.get("inputValue"),
                    context.get("value"),
                    {
                        max: prop("max"),
                        allowOverflow: prop("allowOverflow"),
                        allowDuplicates: prop("allowDuplicates"),
                        sanitizeValue: prop("sanitizeValue"),
                        validate: prop("validate"),
                        onValueInvalid: prop("onValueInvalid"),
                    },
                );
                if (next) {
                    context.set("value", next);
                    context.set("inputValue", "");
                }
            },
            handlePaste({ context, event, prop }) {
                if (event.type !== "INPUT.PASTE") return;
                if (!prop("addOnPaste")) return;
                const parts = splitByDelimiter(event.value, prop("delimiter"));
                const items = parts ?? [event.value];
                let current = [...context.get("value")];
                for (const item of items) {
                    const next = tryAddTag(item, current, {
                        max: prop("max"),
                        allowOverflow: prop("allowOverflow"),
                        allowDuplicates: prop("allowDuplicates"),
                        sanitizeValue: prop("sanitizeValue"),
                        validate: prop("validate"),
                        onValueInvalid: prop("onValueInvalid"),
                    });
                    if (next) current = next;
                }
                context.set("value", current);
                context.set("inputValue", "");
            },
            highlightLastTag({ context, prop }) {
                const values = context.get("value");
                if (values.length === 0) return;
                const last = values.length - 1;
                context.set(
                    "highlightedTagId",
                    tagId(
                        { id: prop("id"), ids: prop("ids") },
                        values[last]!,
                        last,
                    ),
                );
            },
            highlightFirstTag({ context, prop }) {
                const values = context.get("value");
                if (values.length === 0) return;
                context.set(
                    "highlightedTagId",
                    tagId({ id: prop("id"), ids: prop("ids") }, values[0]!, 0),
                );
            },
            highlightPrevTag({ context, prop }) {
                const values = context.get("value");
                const idx = indexOfTagId(
                    { id: prop("id"), ids: prop("ids") },
                    values,
                    context.get("highlightedTagId"),
                );
                if (idx > 0) {
                    context.set(
                        "highlightedTagId",
                        tagId(
                            { id: prop("id"), ids: prop("ids") },
                            values[idx - 1]!,
                            idx - 1,
                        ),
                    );
                }
            },
            highlightNextTag({ context, prop }) {
                const values = context.get("value");
                const idx = indexOfTagId(
                    { id: prop("id"), ids: prop("ids") },
                    values,
                    context.get("highlightedTagId"),
                );
                if (idx >= 0 && idx < values.length - 1) {
                    context.set(
                        "highlightedTagId",
                        tagId(
                            { id: prop("id"), ids: prop("ids") },
                            values[idx + 1]!,
                            idx + 1,
                        ),
                    );
                }
            },
            highlightClickedTag({ context, event }) {
                if (event.type !== "TAG.CLICK") return;
                context.set("highlightedTagId", event.id);
            },
            deleteHighlightedTag({ context, prop, send }) {
                const values = context.get("value");
                const idx = indexOfTagId(
                    { id: prop("id"), ids: prop("ids") },
                    values,
                    context.get("highlightedTagId"),
                );
                if (idx === -1) return;
                const next = values.filter((_, i) => i !== idx);
                context.set("value", next);
                const accepted = context.get("value");
                if (!arraysEqual(accepted, next)) return;
                if (accepted.length === 0) {
                    context.set("highlightedTagId", null);
                    send({ type: "INPUT.FOCUS" });
                    return;
                }
                const nextIdx = Math.max(0, idx - 1);
                context.set(
                    "highlightedTagId",
                    tagId(
                        { id: prop("id"), ids: prop("ids") },
                        accepted[nextIdx]!,
                        nextIdx,
                    ),
                );
            },
            deleteTagAtIndex({ context, event, prop }) {
                if (event.type !== "TAG.DELETE") return;
                const values = context.get("value");
                if (event.index < 0 || event.index >= values.length) return;
                const highlighted = context.get("highlightedTagId");
                const highlightedIdx = indexOfTagId(
                    { id: prop("id"), ids: prop("ids") },
                    values,
                    highlighted,
                );
                const next = values.filter((_, i) => i !== event.index);
                context.set("value", next);
                const accepted = context.get("value");
                if (!arraysEqual(accepted, next)) return;
                if (highlightedIdx === event.index) {
                    context.set("highlightedTagId", null);
                } else if (highlightedIdx > event.index) {
                    const shiftedIdx = highlightedIdx - 1;
                    context.set(
                        "highlightedTagId",
                        tagId(
                            { id: prop("id"), ids: prop("ids") },
                            accepted[shiftedIdx]!,
                            shiftedIdx,
                        ),
                    );
                }
            },
            startEditingTag({ context, event }) {
                if (event.type !== "TAG.DBLCLICK") return;
                context.set("highlightedTagId", event.id);
                context.set("editedTagId", event.id);
                context.set("editedTagValue", event.value);
            },
            startEditingHighlightedTag({ context, prop }) {
                const values = context.get("value");
                const highlighted = context.get("highlightedTagId");
                const idx = indexOfTagId(
                    { id: prop("id"), ids: prop("ids") },
                    values,
                    highlighted,
                );
                if (idx === -1) return;
                context.set("editedTagId", highlighted);
                context.set("editedTagValue", values[idx]!);
            },
            setEditedTagValue({ context, event }) {
                if (event.type !== "TAG.INPUT.CHANGE") return;
                context.set("editedTagValue", event.value);
            },
            commitEditedTag({ context, prop }) {
                const editedId = context.get("editedTagId");
                if (!editedId) return;
                const values = context.get("value");
                const idx = indexOfTagId(
                    { id: prop("id"), ids: prop("ids") },
                    values,
                    editedId,
                );
                const sanitize = prop("sanitizeValue");
                const rawEdited = context.get("editedTagValue");
                const trimmed = sanitize
                    ? sanitize(rawEdited)
                    : rawEdited.trim();
                if (idx !== -1 && trimmed) {
                    const isDuplicate =
                        !prop("allowDuplicates") &&
                        values.some((v, i) => i !== idx && v === trimmed);
                    if (!isDuplicate) {
                        const next = [...values];
                        next[idx] = trimmed;
                        context.set("value", next);
                    }
                }
                context.set("editedTagId", null);
                context.set("editedTagValue", "");
            },
            setInputValue({ context, event }) {
                if (event.type !== "INPUT.SET") return;
                context.set("inputValue", event.value);
            },
            cancelEditedTag({ context }) {
                context.set("editedTagId", null);
                context.set("editedTagValue", "");
            },
            addExplicitValue({ context, event, prop }) {
                if (event.type !== "VALUE.ADD") return;
                const next = tryAddTag(event.value, context.get("value"), {
                    max: prop("max"),
                    allowOverflow: prop("allowOverflow"),
                    allowDuplicates: prop("allowDuplicates"),
                    sanitizeValue: prop("sanitizeValue"),
                    validate: prop("validate"),
                    onValueInvalid: prop("onValueInvalid"),
                });
                if (next) context.set("value", next);
            },
            setValue({ context, event, prop }) {
                if (event.type !== "VALUE.SET") return;
                const next = [...event.value];
                context.set("value", next);
                const accepted = context.get("value");
                const highlighted = context.get("highlightedTagId");
                if (
                    highlighted !== null &&
                    indexOfTagId(
                        { id: prop("id"), ids: prop("ids") },
                        accepted,
                        highlighted,
                    ) === -1
                ) {
                    context.set("highlightedTagId", null);
                }
            },
            updateValueAtIndex({ context, event, prop }) {
                if (event.type !== "VALUE.UPDATE") return;
                const values = context.get("value");
                if (event.index < 0 || event.index >= values.length) return;
                const highlighted = context.get("highlightedTagId");
                const highlightedIdx = indexOfTagId(
                    { id: prop("id"), ids: prop("ids") },
                    values,
                    highlighted,
                );
                const next = [...values];
                next[event.index] = event.value;
                context.set("value", next);
                const accepted = context.get("value");
                if (!arraysEqual(accepted, next)) return;
                if (highlightedIdx === event.index) {
                    context.set(
                        "highlightedTagId",
                        tagId(
                            { id: prop("id"), ids: prop("ids") },
                            accepted[event.index]!,
                            event.index,
                        ),
                    );
                }
            },
            clearValues({ context, event, prop }) {
                if (event.type === "VALUE.CLEAR" && event.id !== undefined) {
                    const values = context.get("value");
                    const idx = indexOfTagId(
                        { id: prop("id"), ids: prop("ids") },
                        values,
                        event.id,
                    );
                    if (idx === -1) return;
                    const highlighted = context.get("highlightedTagId");
                    const highlightedIdx = indexOfTagId(
                        { id: prop("id"), ids: prop("ids") },
                        values,
                        highlighted,
                    );
                    const next = values.filter((_, i) => i !== idx);
                    context.set("value", next);
                    const accepted = context.get("value");
                    if (!arraysEqual(accepted, next)) return;
                    if (highlightedIdx === idx) {
                        context.set("highlightedTagId", null);
                    } else if (highlightedIdx > idx) {
                        const shiftedIdx = highlightedIdx - 1;
                        context.set(
                            "highlightedTagId",
                            tagId(
                                { id: prop("id"), ids: prop("ids") },
                                accepted[shiftedIdx]!,
                                shiftedIdx,
                            ),
                        );
                    }
                    return;
                }
                context.set("value", []);
                context.set("highlightedTagId", null);
            },
            setFieldsetDisabled({ context, event }) {
                if (event.type !== "FIELDSET.DISABLED_CHANGE") return;
                context.set("fieldsetDisabled", event.disabled);
            },
            resetValue({ context, refs }) {
                context.set("value", [...refs.get("initialValue")]);
                context.set("inputValue", "");
                context.set("highlightedTagId", null);
                context.set("editedTagId", null);
                context.set("editedTagValue", "");
            },
        },
    },
});
