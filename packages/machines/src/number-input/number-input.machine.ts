import { createMachine } from "@pureform/fsm-core";

import type {
    NumberInputMachine,
    NumberInputProps,
    NumberInputSchema,
} from "./number-input.types";

const SPIN_DELAY = 300;
const SPIN_INTERVAL = 50;

const decimalsOf = (n: number): number => {
    if (!Number.isFinite(n)) return 0;
    const text = String(n);
    const exp = text.indexOf("e-");
    if (exp !== -1) {
        const mantissa = text.slice(0, exp);
        const dot = mantissa.indexOf(".");
        const mantissaDecimals = dot === -1 ? 0 : mantissa.length - dot - 1;
        return Number(text.slice(exp + 2)) + mantissaDecimals;
    }
    const dot = text.indexOf(".");
    return dot === -1 ? 0 : text.length - dot - 1;
};

const defaultStepFor = (options?: Intl.NumberFormatOptions): number =>
    options?.style === "percent" ? 0.01 : 1;

export function parseNumber(
    text: string,
    locale = "en-US",
    options?: Intl.NumberFormatOptions,
): number {
    const trimmed = text.trim();
    if (trimmed === "") return Number.NaN;
    if (!options) {
        const normalized = trimmed.replace(/\u2212/g, "-");
        const num = Number(normalized);
        return Number.isFinite(num) ? num : Number.NaN;
    }

    let group = ",";
    let decimal = ".";
    let minus = "-";
    const digitMap = new Map<string, string>();
    const numberingOption = options.numberingSystem
        ? { numberingSystem: options.numberingSystem }
        : {};
    try {
        const {
            minimumSignificantDigits: _minSig,
            maximumSignificantDigits: _maxSig,
            roundingPriority: _roundingPriority,
            roundingIncrement: _roundingIncrement,
            ...probeOptions
        } = options;
        const parts = new Intl.NumberFormat(locale, {
            ...probeOptions,
            ...numberingOption,
            minimumFractionDigits: 1,
            maximumFractionDigits: Math.max(
                2,
                options.maximumFractionDigits ?? 2,
            ),
            useGrouping: true,
        }).formatToParts(-12345.6);
        group = parts.find((p) => p.type === "group")?.value ?? ",";
        decimal = parts.find((p) => p.type === "decimal")?.value ?? ".";
        minus = parts.find((p) => p.type === "minusSign")?.value ?? "-";
    } catch {
        // Fallback to default separators.
    }
    try {
        const digitFormatter = new Intl.NumberFormat(locale, {
            ...numberingOption,
            useGrouping: false,
        });
        for (let i = 0; i <= 9; i++) {
            digitMap.set(digitFormatter.format(i), String(i));
        }
    } catch {
        // Fallback to ASCII digits only.
    }

    let normalized = "";
    for (const char of trimmed) {
        if (
            char === group ||
            ((group === "\u00a0" || group === "\u202f") &&
                (char === " " || char === "\u00a0" || char === "\u202f"))
        ) {
            continue;
        }
        const mappedDigit = digitMap.get(char);
        if (mappedDigit !== undefined) {
            normalized += mappedDigit;
        } else if (char === decimal) {
            normalized += ".";
        } else if (char === minus || char === "-" || char === "\u2212") {
            if (normalized === "") normalized += "-";
        } else if (char >= "0" && char <= "9") {
            normalized += char;
        }
    }

    if (normalized === "" || normalized === "-" || normalized === ".") {
        return Number.NaN;
    }
    const num = Number(normalized);
    if (Number.isNaN(num)) return Number.NaN;
    return options.style === "percent" ? num / 100 : num;
}

export function formatNumber(
    value: number,
    locale = "en-US",
    options?: Intl.NumberFormatOptions,
): string {
    if (Number.isNaN(value) || !Number.isFinite(value)) return "";
    if (!options) return String(value);
    try {
        return new Intl.NumberFormat(locale, options).format(value);
    } catch {
        return String(value);
    }
}

export function clampNumber(value: number, min: number, max: number): number {
    if (Number.isNaN(value)) return value;
    return Math.min(max, Math.max(min, value));
}

function stepNumber(
    current: number,
    direction: 1 | -1,
    step: number,
    min: number,
    max: number,
    allowOverflow: boolean,
): number {
    const from = Number.isNaN(current)
        ? min > Number.MIN_SAFE_INTEGER
            ? min
            : 0
        : current;
    const places = Math.max(decimalsOf(step), decimalsOf(from));
    const raw = from + direction * step;
    const rounded =
        places > 0 ? Number(raw.toFixed(Math.min(places, 20))) : raw;
    return allowOverflow ? rounded : clampNumber(rounded, min, max);
}

function resolveFormattedDefault(
    rawDefault: string,
    locale: string | undefined,
    formatOptions: Intl.NumberFormatOptions | undefined,
): string {
    if (rawDefault === "" || !formatOptions) return rawDefault;
    const parsed = parseNumber(rawDefault, locale, formatOptions);
    if (Number.isNaN(parsed)) return rawDefault;
    const formatted = formatNumber(parsed, locale, formatOptions);
    const roundTripped = parseNumber(formatted, locale, formatOptions);
    return roundTripped === parsed ? formatted : rawDefault;
}

export const machine: NumberInputMachine = createMachine<NumberInputSchema>({
    props({ props }) {
        const step = props.step ?? defaultStepFor(props.formatOptions);
        return {
            ...props,
            id: props.id ?? "number-input",
            dir: props.dir ?? "ltr",
            locale: props.locale ?? "en-US",
            min: props.min ?? Number.MIN_SAFE_INTEGER,
            max: props.max ?? Number.MAX_SAFE_INTEGER,
            step,
            smallStep: props.smallStep ?? step / 10,
            largeStep: props.largeStep ?? 10,
            allowOverflow: Boolean(props.allowOverflow),
            clampValueOnBlur: props.clampValueOnBlur ?? true,
            allowMouseWheel: Boolean(props.allowMouseWheel),
            spinOnPress: props.spinOnPress ?? true,
            focusInputOnChange: props.focusInputOnChange ?? true,
            disabled: Boolean(props.disabled),
            invalid: Boolean(props.invalid),
            required: Boolean(props.required),
            readOnly: Boolean(props.readOnly),
            inputMode: props.inputMode ?? "decimal",
        } as NumberInputProps;
    },

    initialState() {
        return "idle";
    },

    refs({ prop }) {
        const value = prop("value");
        return {
            initialValue:
                value ??
                resolveFormattedDefault(
                    prop("defaultValue") ?? "",
                    prop("locale"),
                    prop("formatOptions"),
                ),
            focusedBeforeSpin: false,
            committedValue: null,
            scrubbedValue: null,
        };
    },

    context({ prop, bindable }) {
        const formattedDefault = resolveFormattedDefault(
            prop("defaultValue") ?? "",
            prop("locale"),
            prop("formatOptions"),
        );
        return {
            value: bindable<string>(() => ({
                defaultValue: formattedDefault,
                value: prop("value"),
                onChange(next) {
                    const num = parseNumber(
                        next,
                        prop("locale"),
                        prop("formatOptions"),
                    );
                    prop("onValueChange")?.({
                        value: next,
                        valueAsNumber: num,
                    });
                },
            })),
            hint: bindable<"increment" | "decrement" | null>(() => ({
                defaultValue: null,
            })),
            fieldsetDisabled: bindable<boolean>(() => ({
                defaultValue: false,
            })),
        };
    },

    watch({ track, prop, refs }) {
        track(
            () => [prop("value")],
            () => {
                refs.set("committedValue", null);
                refs.set("scrubbedValue", null);
            },
        );
    },

    on: {
        "VALUE.SET": {
            actions: ["setValue"],
        },
        "VALUE.CLEAR": {
            actions: ["clearValue"],
        },
        "INPUT.CHANGE": {
            guard: "isInteractive",
            actions: ["setInputValue"],
        },
        "INPUT.COMMIT": {
            guard: "isInteractive",
            actions: ["clampAndFormat", "notifyCommit"],
        },
        "INPUT.INCREMENT": {
            guard: "isInteractive",
            actions: ["increment"],
        },
        "INPUT.DECREMENT": {
            guard: "isInteractive",
            actions: ["decrement"],
        },
        "INPUT.SET_MIN": {
            guard: "isInteractive",
            actions: ["setToMin"],
        },
        "INPUT.SET_MAX": {
            guard: "isInteractive",
            actions: ["setToMax"],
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
                FOCUS: {
                    guard: "isNotDisabled",
                    target: "focused",
                    actions: ["notifyFocus"],
                },
                "INPUT.FOCUS": {
                    target: "focused",
                    actions: ["notifyFocus"],
                },
                "TRIGGER.PRESS_DOWN": [
                    {
                        guard: "canStartSpin",
                        target: "before:spin",
                        actions: [
                            "markIdleBeforeSpin",
                            "setHint",
                            "stepByHint",
                        ],
                    },
                    {
                        guard: "isInteractive",
                        actions: [
                            "setHint",
                            "stepByHintForCommit",
                            "clearHint",
                            "notifyCommit",
                        ],
                    },
                ],
                "SCRUBBER.START": {
                    guard: "isInteractive",
                    target: "scrubbing",
                    actions: ["markIdleBeforeSpin", "notifyScrubStart"],
                },
            },
        },

        focused: {
            on: {
                "INPUT.BLUR": {
                    target: "idle",
                    actions: ["clampAndFormat", "notifyCommit", "notifyBlur"],
                },
                "INPUT.WHEEL": {
                    guard: "canWheel",
                    actions: ["handleWheel"],
                },
                "TRIGGER.PRESS_DOWN": [
                    {
                        guard: "canStartSpin",
                        target: "before:spin",
                        actions: [
                            "markFocusedBeforeSpin",
                            "setHint",
                            "stepByHint",
                        ],
                    },
                    {
                        guard: "isInteractive",
                        actions: [
                            "setHint",
                            "stepByHintForCommit",
                            "clearHint",
                            "notifyCommit",
                        ],
                    },
                ],
                "SCRUBBER.START": {
                    guard: "isInteractive",
                    target: "scrubbing",
                    actions: ["markFocusedBeforeSpin", "notifyScrubStart"],
                },
            },
        },

        "before:spin": {
            effects: ["waitBeforeSpin"],
            on: {
                "SPIN.START": {
                    target: "spinning",
                },
                "INPUT.WHEEL": {
                    guard: "canWheel",
                    actions: ["handleWheel"],
                },
                "TRIGGER.PRESS_UP": [
                    {
                        guard: "shouldReturnToFocused",
                        target: "focused",
                        actions: ["clearHint", "notifyCommit"],
                    },
                    {
                        target: "idle",
                        actions: ["clearHint", "notifyCommit"],
                    },
                ],
                "INPUT.BLUR": {
                    target: "idle",
                    actions: [
                        "clearHint",
                        "clampAndFormat",
                        "notifyCommit",
                        "notifyBlur",
                    ],
                },
            },
        },

        spinning: {
            effects: ["spinInterval"],
            on: {
                "INPUT.WHEEL": {
                    guard: "canWheel",
                    actions: ["handleWheel"],
                },
                "TRIGGER.PRESS_UP": [
                    {
                        guard: "shouldReturnToFocused",
                        target: "focused",
                        actions: ["clearHint", "notifyCommit"],
                    },
                    {
                        target: "idle",
                        actions: ["clearHint", "notifyCommit"],
                    },
                ],
                "INPUT.BLUR": {
                    target: "idle",
                    actions: [
                        "clearHint",
                        "clampAndFormat",
                        "notifyCommit",
                        "notifyBlur",
                    ],
                },
            },
        },

        scrubbing: {
            on: {
                "SCRUBBER.MOVE": {
                    guard: "isInteractive",
                    actions: ["scrubValue"],
                },
                "SCRUBBER.END": [
                    {
                        guard: "shouldReturnToFocused",
                        target: "focused",
                        actions: ["notifyCommit", "notifyScrubEnd"],
                    },
                    {
                        target: "idle",
                        actions: ["notifyCommit", "notifyScrubEnd"],
                    },
                ],
                "INPUT.BLUR": {
                    target: "idle",
                    actions: [
                        "clampAndFormat",
                        "notifyCommit",
                        "notifyScrubEnd",
                        "notifyBlur",
                    ],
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
            canWheel({ prop, context }) {
                return (
                    Boolean(prop("allowMouseWheel")) &&
                    !prop("disabled") &&
                    !context.get("fieldsetDisabled") &&
                    !prop("readOnly")
                );
            },
            canStartSpin({ prop, context }) {
                return (
                    !prop("disabled") &&
                    !context.get("fieldsetDisabled") &&
                    !prop("readOnly") &&
                    prop("spinOnPress") !== false
                );
            },
            shouldReturnToFocused({ refs }) {
                return refs.get("focusedBeforeSpin");
            },
        },

        effects: {
            waitBeforeSpin({ send }) {
                const timer = setTimeout(() => {
                    send({ type: "SPIN.START" });
                }, SPIN_DELAY);
                return () => clearTimeout(timer);
            },
            spinInterval({ context, prop, send }) {
                const timer = setInterval(() => {
                    const hint = context.get("hint");
                    if (!hint) return;
                    const disabled =
                        Boolean(prop("disabled")) ||
                        context.get("fieldsetDisabled") ||
                        Boolean(prop("readOnly"));
                    if (disabled) {
                        send({ type: "TRIGGER.PRESS_UP" });
                        return;
                    }
                    if (!prop("allowOverflow")) {
                        const current = parseNumber(
                            context.get("value"),
                            prop("locale"),
                            prop("formatOptions"),
                        );
                        const min = prop("min") ?? Number.MIN_SAFE_INTEGER;
                        const max = prop("max") ?? Number.MAX_SAFE_INTEGER;
                        if (
                            (hint === "increment" &&
                                !Number.isNaN(current) &&
                                current >= max) ||
                            (hint === "decrement" &&
                                !Number.isNaN(current) &&
                                current <= min)
                        ) {
                            send({ type: "TRIGGER.PRESS_UP" });
                            return;
                        }
                    }
                    send({
                        type:
                            hint === "increment"
                                ? "INPUT.INCREMENT"
                                : "INPUT.DECREMENT",
                    });
                }, SPIN_INTERVAL);
                return () => clearInterval(timer);
            },
        },

        actions: {
            markIdleBeforeSpin({ refs }) {
                refs.set("focusedBeforeSpin", false);
            },
            markFocusedBeforeSpin({ refs }) {
                refs.set("focusedBeforeSpin", true);
            },
            setHint({ context, event }) {
                if (event.type === "TRIGGER.PRESS_DOWN") {
                    context.set("hint", event.hint);
                }
            },
            clearHint({ context }) {
                context.set("hint", null);
            },
            stepByHint({ context, prop, event }) {
                const hint =
                    event.type === "TRIGGER.PRESS_DOWN"
                        ? event.hint
                        : context.get("hint");
                if (!hint) return;
                const locale = prop("locale") ?? "en-US";
                const formatOptions = prop("formatOptions");
                const min = prop("min") ?? Number.MIN_SAFE_INTEGER;
                const max = prop("max") ?? Number.MAX_SAFE_INTEGER;
                const step = prop("step") ?? defaultStepFor(formatOptions);
                const allowOverflow = Boolean(prop("allowOverflow"));
                const current = parseNumber(
                    context.get("value"),
                    locale,
                    formatOptions,
                );
                const next = stepNumber(
                    current,
                    hint === "increment" ? 1 : -1,
                    step,
                    min,
                    max,
                    allowOverflow,
                );
                const formatted = formatNumber(next, locale, formatOptions);
                context.set("value", formatted);
            },
            stepByHintForCommit({ context, prop, refs, event }) {
                const hint =
                    event.type === "TRIGGER.PRESS_DOWN"
                        ? event.hint
                        : context.get("hint");
                if (!hint) return;
                const locale = prop("locale") ?? "en-US";
                const formatOptions = prop("formatOptions");
                const min = prop("min") ?? Number.MIN_SAFE_INTEGER;
                const max = prop("max") ?? Number.MAX_SAFE_INTEGER;
                const step = prop("step") ?? defaultStepFor(formatOptions);
                const allowOverflow = Boolean(prop("allowOverflow"));
                const current = parseNumber(
                    context.get("value"),
                    locale,
                    formatOptions,
                );
                const next = stepNumber(
                    current,
                    hint === "increment" ? 1 : -1,
                    step,
                    min,
                    max,
                    allowOverflow,
                );
                const formatted = formatNumber(next, locale, formatOptions);
                context.set("value", formatted);
                refs.set("committedValue", formatted);
            },
            setInputValue({ context, event, refs }) {
                if (event.type === "INPUT.CHANGE") {
                    refs.set("committedValue", null);
                    refs.set("scrubbedValue", null);
                    context.set("value", event.value);
                }
            },
            setValue({ context, prop, event, refs }) {
                if (event.type !== "VALUE.SET") return;
                refs.set("committedValue", null);
                refs.set("scrubbedValue", null);
                const locale = prop("locale") ?? "en-US";
                const formatOptions = prop("formatOptions");
                if (typeof event.value === "number") {
                    const formatted = formatNumber(
                        event.value,
                        locale,
                        formatOptions,
                    );
                    context.set("value", formatted);
                } else {
                    context.set("value", event.value);
                }
            },
            clearValue({ context, refs }) {
                refs.set("committedValue", null);
                refs.set("scrubbedValue", null);
                context.set("value", "");
            },
            increment({ context, prop, event, refs }) {
                refs.set("committedValue", null);
                refs.set("scrubbedValue", null);
                const locale = prop("locale") ?? "en-US";
                const formatOptions = prop("formatOptions");
                const min = prop("min") ?? Number.MIN_SAFE_INTEGER;
                const max = prop("max") ?? Number.MAX_SAFE_INTEGER;
                const step =
                    (event.type === "INPUT.INCREMENT"
                        ? event.step
                        : undefined) ??
                    prop("step") ??
                    defaultStepFor(formatOptions);
                const allowOverflow = Boolean(prop("allowOverflow"));
                const current = parseNumber(
                    context.get("value"),
                    locale,
                    formatOptions,
                );
                const next = stepNumber(
                    current,
                    1,
                    step,
                    min,
                    max,
                    allowOverflow,
                );
                context.set("value", formatNumber(next, locale, formatOptions));
            },
            decrement({ context, prop, event, refs }) {
                refs.set("committedValue", null);
                refs.set("scrubbedValue", null);
                const locale = prop("locale") ?? "en-US";
                const formatOptions = prop("formatOptions");
                const min = prop("min") ?? Number.MIN_SAFE_INTEGER;
                const max = prop("max") ?? Number.MAX_SAFE_INTEGER;
                const step =
                    (event.type === "INPUT.DECREMENT"
                        ? event.step
                        : undefined) ??
                    prop("step") ??
                    defaultStepFor(formatOptions);
                const allowOverflow = Boolean(prop("allowOverflow"));
                const current = parseNumber(
                    context.get("value"),
                    locale,
                    formatOptions,
                );
                const next = stepNumber(
                    current,
                    -1,
                    step,
                    min,
                    max,
                    allowOverflow,
                );
                context.set("value", formatNumber(next, locale, formatOptions));
            },
            handleWheel({ context, prop, event, refs }) {
                if (event.type !== "INPUT.WHEEL") return;
                event.preventDefault?.();
                if (event.deltaY === 0) return;
                refs.set("committedValue", null);
                refs.set("scrubbedValue", null);
                const direction = event.deltaY < 0 ? 1 : -1;
                const locale = prop("locale") ?? "en-US";
                const formatOptions = prop("formatOptions");
                const min = prop("min") ?? Number.MIN_SAFE_INTEGER;
                const max = prop("max") ?? Number.MAX_SAFE_INTEGER;
                const step = prop("step") ?? defaultStepFor(formatOptions);
                const allowOverflow = Boolean(prop("allowOverflow"));
                const current = parseNumber(
                    context.get("value"),
                    locale,
                    formatOptions,
                );
                const next = stepNumber(
                    current,
                    direction,
                    step,
                    min,
                    max,
                    allowOverflow,
                );
                context.set("value", formatNumber(next, locale, formatOptions));
            },
            scrubValue({ context, prop, event, refs }) {
                if (event.type !== "SCRUBBER.MOVE") return;
                if (event.delta === 0 || !Number.isFinite(event.delta)) return;
                const direction = event.delta > 0 ? 1 : -1;
                const locale = prop("locale") ?? "en-US";
                const formatOptions = prop("formatOptions");
                const min = prop("min") ?? Number.MIN_SAFE_INTEGER;
                const max = prop("max") ?? Number.MAX_SAFE_INTEGER;
                const baseStep =
                    event.step ?? prop("step") ?? defaultStepFor(formatOptions);
                const totalStep = baseStep * Math.abs(event.delta);
                const allowOverflow = Boolean(prop("allowOverflow"));
                const previousPending = refs.get("scrubbedValue");
                const baseValue = previousPending ?? context.get("value");
                const current = parseNumber(baseValue, locale, formatOptions);
                const next = stepNumber(
                    current,
                    direction,
                    totalStep,
                    min,
                    max,
                    allowOverflow,
                );
                const formatted = formatNumber(next, locale, formatOptions);
                refs.set("committedValue", formatted);
                refs.set("scrubbedValue", formatted);
                if (
                    previousPending !== null &&
                    formatted !== previousPending &&
                    formatted === context.get("value")
                ) {
                    prop("onValueChange")?.({
                        value: formatted,
                        valueAsNumber: next,
                    });
                } else {
                    context.set("value", formatted);
                }
            },
            notifyScrubStart({ context, prop, refs }) {
                refs.set("committedValue", null);
                refs.set("scrubbedValue", null);
                const value = context.get("value");
                const valueAsNumber = parseNumber(
                    value,
                    prop("locale"),
                    prop("formatOptions"),
                );
                prop("onScrubStart")?.({ value, valueAsNumber });
            },
            notifyScrubEnd({ context, prop, refs }) {
                const pending = refs.get("scrubbedValue");
                refs.set("scrubbedValue", null);
                const value = pending ?? context.get("value");
                const valueAsNumber = parseNumber(
                    value,
                    prop("locale"),
                    prop("formatOptions"),
                );
                prop("onScrubEnd")?.({ value, valueAsNumber });
            },
            setToMin({ context, prop, refs }) {
                const min = prop("min") ?? Number.MIN_SAFE_INTEGER;
                if (min <= Number.MIN_SAFE_INTEGER) return;
                refs.set("committedValue", null);
                refs.set("scrubbedValue", null);
                const formatted = formatNumber(
                    min,
                    prop("locale") ?? "en-US",
                    prop("formatOptions"),
                );
                context.set("value", formatted);
            },
            setToMax({ context, prop, refs }) {
                const max = prop("max") ?? Number.MAX_SAFE_INTEGER;
                if (max >= Number.MAX_SAFE_INTEGER) return;
                refs.set("committedValue", null);
                refs.set("scrubbedValue", null);
                const formatted = formatNumber(
                    max,
                    prop("locale") ?? "en-US",
                    prop("formatOptions"),
                );
                context.set("value", formatted);
            },
            clampAndFormat({ context, prop, refs }) {
                const pendingScrub = refs.get("scrubbedValue");
                const raw = pendingScrub ?? context.get("value");
                if (raw.trim() === "") {
                    refs.set("committedValue", "");
                    if (pendingScrub !== null) refs.set("scrubbedValue", "");
                    if (raw !== "") context.set("value", "");
                    return;
                }
                const locale = prop("locale") ?? "en-US";
                const formatOptions = prop("formatOptions");
                const parsed = parseNumber(raw, locale, formatOptions);
                if (Number.isNaN(parsed)) {
                    refs.set("committedValue", "");
                    if (pendingScrub !== null) refs.set("scrubbedValue", "");
                    context.set("value", "");
                    return;
                }
                const min = prop("min") ?? Number.MIN_SAFE_INTEGER;
                const max = prop("max") ?? Number.MAX_SAFE_INTEGER;
                const shouldClamp =
                    prop("clampValueOnBlur") !== false &&
                    !prop("allowOverflow");
                const finalNum = shouldClamp
                    ? clampNumber(parsed, min, max)
                    : parsed;
                const formatted = formatNumber(finalNum, locale, formatOptions);
                refs.set("committedValue", formatted);
                if (pendingScrub !== null) refs.set("scrubbedValue", formatted);
                if (formatted !== raw) {
                    context.set("value", formatted);
                }
                if (parsed < min) {
                    prop("onValueInvalid")?.({
                        reason: "rangeUnderflow",
                        value: formatted,
                        valueAsNumber: finalNum,
                    });
                } else if (parsed > max) {
                    prop("onValueInvalid")?.({
                        reason: "rangeOverflow",
                        value: formatted,
                        valueAsNumber: finalNum,
                    });
                }
            },
            notifyCommit({ context, prop, refs }) {
                const pending = refs.get("committedValue");
                refs.set("committedValue", null);
                const value = pending ?? context.get("value");
                prop("onValueCommit")?.({
                    value,
                    valueAsNumber: parseNumber(
                        value,
                        prop("locale"),
                        prop("formatOptions"),
                    ),
                });
            },
            notifyFocus({ context, prop }) {
                const value = context.get("value");
                prop("onFocusChange")?.({
                    focused: true,
                    value,
                    valueAsNumber: parseNumber(
                        value,
                        prop("locale"),
                        prop("formatOptions"),
                    ),
                });
            },
            notifyBlur({ context, prop }) {
                const value = context.get("value");
                prop("onFocusChange")?.({
                    focused: false,
                    value,
                    valueAsNumber: parseNumber(
                        value,
                        prop("locale"),
                        prop("formatOptions"),
                    ),
                });
            },
            setFieldsetDisabled({ context, event }) {
                if (event.type === "FIELDSET.DISABLED_CHANGE") {
                    context.set("fieldsetDisabled", event.disabled);
                }
            },
            resetValue({ context, refs }) {
                refs.set("committedValue", null);
                refs.set("scrubbedValue", null);
                context.set("value", refs.get("initialValue"));
            },
        },
    },
});
