import { createMachine } from "@pureform/fsm-core";

import type {
    PinInputMachine,
    PinInputSchema,
    PinInputType,
} from "./pin-input.types";

const REGEX: Record<PinInputType, RegExp> = {
    numeric: /^[0-9]$/,
    alphabetic: /^[a-zA-Z]$/,
    alphanumeric: /^[a-zA-Z0-9]$/,
};

function isValidChar(
    char: string,
    type: PinInputType,
    pattern?: string | undefined,
): boolean {
    if (char.length !== 1) return false;
    if (pattern) {
        return new RegExp(pattern).test(char);
    }
    return REGEX[type].test(char);
}

function normalizeValue(raw: readonly string[], count: number): string[] {
    const out = new Array<string>(count).fill("");
    for (let i = 0; i < count; i++) {
        out[i] = raw[i] ?? "";
    }
    return out;
}

function arraysEqual(a: readonly string[], b: readonly string[]): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return false;
    }
    return true;
}

function firstEmptyIndex(values: readonly string[], count: number): number {
    for (let i = 0; i < count; i++) {
        if (!values[i]) return i;
    }
    return Math.max(0, count - 1);
}

export const machine: PinInputMachine = createMachine<PinInputSchema>({
    props({ props }) {
        const count = Math.max(1, props.count ?? 4);
        return {
            ...props,
            id: props.id ?? "",
            dir: props.dir ?? "ltr",
            count,
            type: props.type ?? "numeric",
            otp: props.otp ?? false,
            mask: props.mask ?? false,
            autoFocus: props.autoFocus ?? false,
            autoSubmit: props.autoSubmit ?? false,
            blurOnComplete: props.blurOnComplete ?? false,
            selectOnFocus: props.selectOnFocus ?? false,
            placeholder: props.placeholder ?? "○",
            disabled: props.disabled ?? false,
            invalid: props.invalid ?? false,
            required: props.required ?? false,
            readOnly: props.readOnly ?? false,
        };
    },

    initialState() {
        return "idle";
    },

    context({ prop, bindable }) {
        return {
            value: bindable<readonly string[]>(() => ({
                defaultValue: normalizeValue(
                    prop("defaultValue") ?? [],
                    prop("count"),
                ),
                value:
                    prop("value") !== undefined
                        ? normalizeValue(prop("value")!, prop("count"))
                        : undefined,
                isEqual: arraysEqual,
                onChange(next) {
                    const normalized = normalizeValue(next, prop("count"));
                    const details = {
                        value: normalized,
                        valueAsString: normalized.join(""),
                    };
                    prop("onValueChange")?.(details);
                },
            })),
            focusedIndex: bindable<number>(() => ({
                defaultValue: -1,
            })),
            fieldsetDisabled: bindable<boolean>(() => ({
                defaultValue: false,
            })),
        };
    },

    watch({ computed, context, prop, send, track }) {
        track(
            () => [computed("isValueComplete")],
            () => {
                if (computed("isValueComplete")) {
                    const normalized = computed("normalizedValue");
                    prop("onValueComplete")?.({
                        value: [...normalized],
                        valueAsString: normalized.join(""),
                    });
                    if (
                        prop("blurOnComplete") &&
                        context.get("focusedIndex") >= 0
                    ) {
                        send({ type: "INPUT.BLUR" });
                    }
                }
            },
        );
    },

    computed: {
        items({ prop }) {
            const count = prop("count");
            return Array.from({ length: count }, (_, i) => i);
        },
        normalizedValue({ context, prop }) {
            return normalizeValue(context.get("value"), prop("count"));
        },
        valueAsString({ computed }) {
            return computed("normalizedValue").join("");
        },
        filledValueLength({ computed }) {
            return computed("normalizedValue").filter((v) => v !== "").length;
        },
        isValueComplete({ computed, prop }) {
            return computed("filledValueLength") === prop("count");
        },
        isDisabled({ prop, context }) {
            return prop("disabled") || context.get("fieldsetDisabled");
        },
    },

    effects: ["trackFormControl"],

    on: {
        "VALUE.SET": {
            actions: ["setValue"],
        },
        "VALUE.SET_AT_INDEX": {
            actions: ["setValueAtIndex"],
        },
        "VALUE.CLEAR": {
            actions: ["clearValue"],
        },
        FOCUS: {
            guard: "isNotDisabled",
            target: "focused",
            actions: ["focusFirstEmpty"],
        },
        "FIELDSET.DISABLED_CHANGE": {
            actions: ["syncFieldsetDisabled"],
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
                    target: "focused",
                    actions: ["setFocusedIndex"],
                },
            },
        },
        focused: {
            on: {
                "INPUT.FOCUS": {
                    guard: "isNotDisabled",
                    actions: ["setFocusedIndex"],
                },
                "INPUT.BLUR": {
                    target: "idle",
                    actions: ["clearFocusedIndex"],
                },
                "INPUT.CHANGE": [
                    {
                        guard: "isInteractive",
                        actions: ["handleChange"],
                    },
                ],
                "INPUT.PASTE": [
                    {
                        guard: "isInteractive",
                        actions: ["handlePaste"],
                    },
                ],
                "INPUT.BACKSPACE": [
                    {
                        guard: "isInteractive",
                        actions: ["handleBackspace"],
                    },
                ],
                "INPUT.DELETE": [
                    {
                        guard: "isInteractive",
                        actions: ["clearAtIndex"],
                    },
                ],
                "INPUT.ARROW_LEFT": {
                    actions: ["focusPrev"],
                },
                "INPUT.ARROW_RIGHT": {
                    actions: ["focusNext"],
                },
                "INPUT.HOME": {
                    actions: ["focusFirst"],
                },
                "INPUT.END": {
                    actions: ["focusLast"],
                },
            },
        },
    },

    implementations: {
        effects: {
            trackFormControl({ host, send }) {
                return host.formControl?.track({
                    part: "hiddenInput",
                    onFieldsetDisabledChange(disabled) {
                        send({ type: "FIELDSET.DISABLED_CHANGE", disabled });
                    },
                    onReset() {
                        send({ type: "FORM.RESET" });
                    },
                });
            },
        },

        guards: {
            isNotDisabled({ computed }) {
                return !computed("isDisabled");
            },
            isInteractive({ computed, prop }) {
                return !computed("isDisabled") && !prop("readOnly");
            },
        },

        actions: {
            setFocusedIndex({ context, event, prop }) {
                if (event.type !== "INPUT.FOCUS") return;
                const clamped = Math.max(
                    0,
                    Math.min(event.index, prop("count") - 1),
                );
                context.set("focusedIndex", clamped);
            },
            clearFocusedIndex({ context }) {
                context.set("focusedIndex", -1);
            },
            focusFirstEmpty({ context, computed, prop }) {
                context.set(
                    "focusedIndex",
                    firstEmptyIndex(computed("normalizedValue"), prop("count")),
                );
            },
            focusFirst({ context }) {
                context.set("focusedIndex", 0);
            },
            focusLast({ context, prop }) {
                context.set("focusedIndex", prop("count") - 1);
            },
            focusPrev({ context, event, prop }) {
                if (event.type !== "INPUT.ARROW_LEFT") return;
                const delta = prop("dir") === "rtl" ? 1 : -1;
                const next = Math.max(
                    0,
                    Math.min(event.index + delta, prop("count") - 1),
                );
                context.set("focusedIndex", next);
            },
            focusNext({ context, event, prop }) {
                if (event.type !== "INPUT.ARROW_RIGHT") return;
                const delta = prop("dir") === "rtl" ? -1 : 1;
                const next = Math.max(
                    0,
                    Math.min(event.index + delta, prop("count") - 1),
                );
                context.set("focusedIndex", next);
            },
            handleChange({ context, computed, event, prop, send }) {
                if (event.type !== "INPUT.CHANGE") return;
                const count = prop("count");
                const type = prop("type");
                const pattern = prop("pattern");
                const sanitize = prop("sanitizeValue");
                const current = [...computed("normalizedValue")];

                if (event.value === "") {
                    current[event.index] = "";
                    context.set("value", current);
                    return;
                }

                const raw = sanitize ? sanitize(event.value) : event.value;

                if (raw === "") {
                    prop("onValueInvalid")?.({
                        value: event.value,
                        index: event.index,
                    });
                    return;
                }

                if (raw.length > 1) {
                    const chars = Array.from(raw).filter((ch) =>
                        isValidChar(ch, type, pattern),
                    );
                    if (chars.length === 0) {
                        prop("onValueInvalid")?.({
                            value: raw,
                            index: event.index,
                        });
                        return;
                    }
                    const start = chars.length >= count ? 0 : event.index;
                    let lastFilled = start;
                    for (
                        let i = 0;
                        i < chars.length && start + i < count;
                        i++
                    ) {
                        current[start + i] = chars[i]!;
                        lastFilled = start + i;
                    }
                    context.set("value", current);
                    if (computed("isValueComplete") && prop("blurOnComplete")) {
                        send({ type: "INPUT.BLUR" });
                    } else {
                        context.set(
                            "focusedIndex",
                            Math.min(lastFilled + 1, count - 1),
                        );
                    }
                    return;
                }

                if (!isValidChar(raw, type, pattern)) {
                    prop("onValueInvalid")?.({
                        value: raw,
                        index: event.index,
                    });
                    return;
                }

                current[event.index] = raw;
                context.set("value", current);
                if (computed("isValueComplete") && prop("blurOnComplete")) {
                    send({ type: "INPUT.BLUR" });
                } else if (event.index < count - 1) {
                    context.set("focusedIndex", event.index + 1);
                }
            },
            handlePaste({ context, computed, event, prop, send }) {
                if (event.type !== "INPUT.PASTE") return;
                const count = prop("count");
                const type = prop("type");
                const pattern = prop("pattern");
                const sanitize = prop("sanitizeValue");
                const sanitized = sanitize
                    ? sanitize(event.value)
                    : event.value;
                const chars = Array.from(sanitized.trim()).filter((ch) =>
                    isValidChar(ch, type, pattern),
                );
                if (chars.length === 0) {
                    prop("onValueInvalid")?.({
                        value: event.value,
                        index: event.index,
                    });
                    return;
                }
                const current = [...computed("normalizedValue")];
                const start = chars.length >= count ? 0 : event.index;
                let lastFilled = start;
                for (let i = 0; i < chars.length && start + i < count; i++) {
                    current[start + i] = chars[i]!;
                    lastFilled = start + i;
                }
                context.set("value", current);
                if (computed("isValueComplete") && prop("blurOnComplete")) {
                    send({ type: "INPUT.BLUR" });
                } else {
                    context.set(
                        "focusedIndex",
                        Math.min(lastFilled + 1, count - 1),
                    );
                }
            },
            handleBackspace({ context, computed, event }) {
                if (event.type !== "INPUT.BACKSPACE") return;
                const current = [...computed("normalizedValue")];
                const index = event.index;
                if (current[index]) {
                    current[index] = "";
                    context.set("value", current);
                    return;
                }
                if (index > 0) {
                    const prev = index - 1;
                    current.splice(prev, 1);
                    current.push("");
                    context.set("value", current);
                    context.set("focusedIndex", prev);
                }
            },
            clearAtIndex({ context, computed, event }) {
                if (event.type !== "INPUT.DELETE") return;
                const current = [...computed("normalizedValue")];
                if (current[event.index]) {
                    current[event.index] = "";
                    context.set("value", current);
                }
            },
            setValue({ context, event, prop }) {
                if (event.type !== "VALUE.SET") return;
                context.set(
                    "value",
                    normalizeValue(event.value, prop("count")),
                );
            },
            setValueAtIndex({ context, computed, event, prop }) {
                if (event.type !== "VALUE.SET_AT_INDEX") return;
                const count = prop("count");
                if (event.index < 0 || event.index >= count) return;
                const current = [...computed("normalizedValue")];
                current[event.index] = event.value;
                context.set("value", current);
            },
            clearValue({ context, prop }) {
                context.set("value", new Array<string>(prop("count")).fill(""));
                if (context.get("focusedIndex") >= 0) {
                    context.set("focusedIndex", 0);
                }
            },
            syncFieldsetDisabled({ context, event }) {
                if (event.type !== "FIELDSET.DISABLED_CHANGE") return;
                context.set("fieldsetDisabled", event.disabled);
            },
            resetValue({ context, prop }) {
                context.set(
                    "value",
                    normalizeValue(prop("defaultValue") ?? [], prop("count")),
                );
            },
        },
    },
});
