import { createMachine } from "@pureform/fsm-core";

import type { SliderMachine, SliderSchema } from "./slider.types";

const sameNumbers = (a: readonly number[], b: readonly number[]): boolean =>
    a.length === b.length && a.every((v, i) => v === b[i]);

const decimalPlaces = (n: number): number => {
    if (!Number.isFinite(n)) return 0;
    const match = /(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(String(n));
    return Math.max(0, (match?.[1]?.length ?? 0) - Number(match?.[2] ?? 0));
};

const roundPrecision = (value: number, step: number, min: number): number => {
    const places = Math.max(decimalPlaces(step), decimalPlaces(min));
    if (places === 0) return Math.round(value);
    const factor = 10 ** places;
    if (!Number.isFinite(factor)) return value;
    return Math.round(value * factor) / factor;
};

export const snapSliderValue = (
    raw: number,
    min: number,
    max: number,
    step: number,
): number => {
    if (!Number.isFinite(raw)) return min;
    const clamped = Math.min(max, Math.max(min, raw));
    if (!(step > 0)) return clamped;
    const snapped = min + Math.round((clamped - min) / step) * step;
    return Math.min(max, Math.max(min, roundPrecision(snapped, step, min)));
};

export const thumbBounds = (
    values: readonly number[],
    index: number,
    min: number,
    max: number,
    step: number,
    minStepsBetweenThumbs: number,
): { readonly low: number; readonly high: number } => {
    const gap = Math.max(0, minStepsBetweenThumbs) * (step > 0 ? step : 0);
    const prev = values[index - 1];
    const next = values[index + 1];
    const low = prev !== undefined ? Math.min(max, prev + gap) : min;
    const high = next !== undefined ? Math.max(min, next - gap) : max;
    return { low, high };
};

export const closestThumbIndex = (
    values: readonly number[],
    target: number,
): number => {
    if (values.length <= 1) return 0;
    let best = 0;
    let bestDistance = Math.abs(values[0]! - target);
    for (let i = 1; i < values.length; i++) {
        const dist = Math.abs(values[i]! - target);
        if (
            dist < bestDistance ||
            (dist === bestDistance && target >= values[i]!)
        ) {
            best = i;
            bestDistance = dist;
        }
    }
    return best;
};

const normalizeSliderValues = (
    values: readonly number[],
    min: number,
    max: number,
    step: number,
    minStepsBetweenThumbs: number,
): number[] => {
    const gap = Math.max(0, minStepsBetweenThumbs) * (step > 0 ? step : 0);
    const out = values.map((v) => snapSliderValue(v, min, max, step));
    for (let i = 1; i < out.length; i++) {
        const floor = Math.min(max, out[i - 1]! + gap);
        if (out[i]! < floor) out[i] = snapSliderValue(floor, min, max, step);
    }
    for (let i = out.length - 2; i >= 0; i--) {
        const ceil = Math.max(min, out[i + 1]! - gap);
        if (out[i]! > ceil) out[i] = snapSliderValue(ceil, min, max, step);
    }
    return out;
};

const moveThumbAt = (
    values: readonly number[],
    index: number,
    raw: number,
    min: number,
    max: number,
    step: number,
    minStepsBetweenThumbs: number,
): number[] => {
    if (index < 0 || index >= values.length) return [...values];
    const { low, high } = thumbBounds(
        values,
        index,
        min,
        max,
        step,
        minStepsBetweenThumbs,
    );
    const snapped = snapSliderValue(raw, min, max, step);
    const clamped = Math.min(high, Math.max(low, snapped));
    const next = [...values];
    next[index] = clamped;
    return next;
};

export const machine: SliderMachine = createMachine<SliderSchema>({
    props({ props }) {
        const min = props.min ?? 0;
        const max = props.max ?? 100;
        const step = props.step ?? 1;
        return {
            id: props.id ?? "",
            ids: props.ids,
            dir: props.dir ?? "ltr",
            min,
            max,
            step,
            largeStep: props.largeStep ?? step * 10,
            minStepsBetweenThumbs: props.minStepsBetweenThumbs ?? 0,
            origin: props.origin ?? "start",
            orientation: props.orientation ?? "horizontal",
            value: props.value,
            defaultValue: props.defaultValue ?? [min],
            disabled: props.disabled ?? false,
            readOnly: props.readOnly ?? false,
            invalid: props.invalid ?? false,
            name: props.name,
            form: props.form,
            getAriaValueText: props.getAriaValueText,
            onValueChange: props.onValueChange,
            onValueChangeEnd: props.onValueChangeEnd,
            onFocusChange: props.onFocusChange,
            interactionSource: props.interactionSource,
        };
    },

    context({ prop, bindable }) {
        return {
            value: bindable<number[]>(() => ({
                value:
                    prop("value") !== undefined
                        ? normalizeSliderValues(
                              prop("value")!,
                              prop("min"),
                              prop("max"),
                              prop("step"),
                              prop("minStepsBetweenThumbs"),
                          )
                        : undefined,
                defaultValue: normalizeSliderValues(
                    prop("defaultValue"),
                    prop("min"),
                    prop("max"),
                    prop("step"),
                    prop("minStepsBetweenThumbs"),
                ),
                isEqual: sameNumbers,
                onChange(value) {
                    prop("onValueChange")?.({ value: [...value] });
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

    watch({ track, context, prop, computed, send }) {
        track(
            () => [context.get("focusedIndex")],
            () => {
                prop("onFocusChange")?.({
                    focusedIndex: context.get("focusedIndex"),
                    value: [...context.get("value")],
                });
            },
        );
        track(
            () => [
                prop("min"),
                prop("max"),
                prop("step"),
                prop("minStepsBetweenThumbs"),
            ],
            () => {
                if (prop("value") !== undefined) return;
                const current = context.get("value");
                const normalized = normalizeSliderValues(
                    current,
                    prop("min"),
                    prop("max"),
                    prop("step"),
                    prop("minStepsBetweenThumbs"),
                );
                if (!sameNumbers(current, normalized)) {
                    context.set("value", normalized);
                }
            },
        );
        track(
            () => [computed("isDisabled")],
            () => {
                if (computed("isDisabled")) {
                    send({ type: "DISABLE" });
                }
            },
        );
    },

    initialState() {
        return "idle";
    },

    effects: ["trackFormControl"],

    computed: {
        isDisabled({ prop, context }) {
            return prop("disabled") || context.get("fieldsetDisabled");
        },
        isInteractive({ computed, prop }) {
            return !computed("isDisabled") && !prop("readOnly");
        },
        isHorizontal({ prop }) {
            return prop("orientation") !== "vertical";
        },
        isRtl({ prop }) {
            return prop("dir") === "rtl";
        },
    },

    on: {
        "VALUE.SET": { actions: ["setValue"] },
        "THUMB_VALUE.SET": { actions: ["setThumbValue"] },
        "FIELDSET.DISABLED_CHANGE": {
            actions: ["syncFieldsetDisabled"],
        },
    },

    states: {
        idle: {
            on: {
                "POINTER.DOWN": {
                    guard: "isInteractive",
                    target: "dragging",
                    actions: ["setPointerValue"],
                },
                FOCUS: {
                    guard: ({ computed }) => !computed("isDisabled"),
                    target: "focus",
                    actions: ["setFocusedIndex"],
                },
                INCREMENT: {
                    guard: "isInteractive",
                    actions: ["increment"],
                },
                DECREMENT: {
                    guard: "isInteractive",
                    actions: ["decrement"],
                },
                HOME: {
                    guard: "isInteractive",
                    actions: ["setToMin"],
                },
                END: {
                    guard: "isInteractive",
                    actions: ["setToMax"],
                },
            },
        },
        focus: {
            on: {
                "POINTER.DOWN": {
                    guard: "isInteractive",
                    target: "dragging",
                    actions: ["setPointerValue"],
                },
                FOCUS: {
                    guard: ({ computed }) => !computed("isDisabled"),
                    actions: ["setFocusedIndex"],
                },
                BLUR: {
                    target: "idle",
                    actions: ["clearFocusedIndex"],
                },
                INCREMENT: {
                    guard: "isInteractive",
                    actions: ["increment"],
                },
                DECREMENT: {
                    guard: "isInteractive",
                    actions: ["decrement"],
                },
                HOME: {
                    guard: "isInteractive",
                    actions: ["setToMin"],
                },
                END: {
                    guard: "isInteractive",
                    actions: ["setToMax"],
                },
                "FIELDSET.DISABLED_CHANGE": {
                    target: "idle",
                    guard: ({ event }) =>
                        event.type === "FIELDSET.DISABLED_CHANGE" &&
                        event.disabled,
                    actions: ["syncFieldsetDisabled", "clearFocusedIndex"],
                },
                DISABLE: {
                    target: "idle",
                    actions: ["clearFocusedIndex"],
                },
            },
        },
        dragging: {
            on: {
                "POINTER.MOVE": {
                    guard: "isInteractive",
                    actions: ["setPointerValue"],
                },
                "POINTER.UP": {
                    target: "focus",
                    actions: ["invokeOnChangeEnd"],
                },
                "POINTER.CANCEL": {
                    target: "focus",
                },
                BLUR: {
                    target: "idle",
                    actions: ["clearFocusedIndex", "invokeOnChangeEnd"],
                },
                "FIELDSET.DISABLED_CHANGE": {
                    target: "idle",
                    guard: ({ event }) =>
                        event.type === "FIELDSET.DISABLED_CHANGE" &&
                        event.disabled,
                    actions: ["syncFieldsetDisabled", "clearFocusedIndex"],
                },
                DISABLE: {
                    target: "idle",
                    actions: ["clearFocusedIndex"],
                },
            },
        },
    },

    implementations: {
        effects: {
            trackFormControl({ send, host }) {
                return host.formControl?.track({
                    part: "root",
                    onFieldsetDisabledChange(disabled) {
                        send({ type: "FIELDSET.DISABLED_CHANGE", disabled });
                    },
                });
            },
        },
        guards: {
            isInteractive({ computed }) {
                return computed("isInteractive");
            },
        },
        actions: {
            setPointerValue({ context, event, prop }) {
                const values = context.get("value");
                let index: number;
                let targetValue: number | undefined;
                if (event.type === "POINTER.DOWN") {
                    targetValue = event.value;
                    index =
                        event.index !== undefined
                            ? event.index
                            : targetValue !== undefined
                              ? closestThumbIndex(values, targetValue)
                              : Math.max(0, context.get("focusedIndex"));
                    context.set("focusedIndex", index);
                } else if (event.type === "POINTER.MOVE") {
                    index = context.get("focusedIndex");
                    targetValue = event.value;
                } else {
                    return;
                }
                if (targetValue === undefined || index < 0) return;
                const next = moveThumbAt(
                    values,
                    index,
                    targetValue,
                    prop("min"),
                    prop("max"),
                    prop("step"),
                    prop("minStepsBetweenThumbs"),
                );
                context.set("value", next);
            },
            setFocusedIndex({ context, event }) {
                if (event.type !== "FOCUS") return;
                context.set("focusedIndex", event.index);
            },
            clearFocusedIndex({ context }) {
                context.set("focusedIndex", -1);
            },
            setValue({ context, event, prop }) {
                if (event.type !== "VALUE.SET") return;
                context.set(
                    "value",
                    normalizeSliderValues(
                        event.value,
                        prop("min"),
                        prop("max"),
                        prop("step"),
                        prop("minStepsBetweenThumbs"),
                    ),
                );
            },
            setThumbValue({ context, event, prop }) {
                if (event.type !== "THUMB_VALUE.SET") return;
                const next = moveThumbAt(
                    context.get("value"),
                    event.index,
                    event.value,
                    prop("min"),
                    prop("max"),
                    prop("step"),
                    prop("minStepsBetweenThumbs"),
                );
                context.set("value", next);
            },
            increment({ context, event, prop }) {
                if (event.type !== "INCREMENT") return;
                const values = context.get("value");
                const index =
                    event.index ?? Math.max(0, context.get("focusedIndex"));
                const current = values[index];
                if (current === undefined) return;
                const delta = event.step ?? prop("step");
                const next = moveThumbAt(
                    values,
                    index,
                    current + delta,
                    prop("min"),
                    prop("max"),
                    prop("step"),
                    prop("minStepsBetweenThumbs"),
                );
                if (sameNumbers(values, next)) return;
                context.set("value", next);
                prop("onValueChangeEnd")?.({ value: [...next] });
            },
            decrement({ context, event, prop }) {
                if (event.type !== "DECREMENT") return;
                const values = context.get("value");
                const index =
                    event.index ?? Math.max(0, context.get("focusedIndex"));
                const current = values[index];
                if (current === undefined) return;
                const delta = event.step ?? prop("step");
                const next = moveThumbAt(
                    values,
                    index,
                    current - delta,
                    prop("min"),
                    prop("max"),
                    prop("step"),
                    prop("minStepsBetweenThumbs"),
                );
                if (sameNumbers(values, next)) return;
                context.set("value", next);
                prop("onValueChangeEnd")?.({ value: [...next] });
            },
            setToMin({ context, event, prop }) {
                if (event.type !== "HOME") return;
                const values = context.get("value");
                const index =
                    event.index ?? Math.max(0, context.get("focusedIndex"));
                if (index < 0 || index >= values.length) return;
                const { low } = thumbBounds(
                    values,
                    index,
                    prop("min"),
                    prop("max"),
                    prop("step"),
                    prop("minStepsBetweenThumbs"),
                );
                const next = moveThumbAt(
                    values,
                    index,
                    low,
                    prop("min"),
                    prop("max"),
                    prop("step"),
                    prop("minStepsBetweenThumbs"),
                );
                if (sameNumbers(values, next)) return;
                context.set("value", next);
                prop("onValueChangeEnd")?.({ value: [...next] });
            },
            setToMax({ context, event, prop }) {
                if (event.type !== "END") return;
                const values = context.get("value");
                const index =
                    event.index ?? Math.max(0, context.get("focusedIndex"));
                if (index < 0 || index >= values.length) return;
                const { high } = thumbBounds(
                    values,
                    index,
                    prop("min"),
                    prop("max"),
                    prop("step"),
                    prop("minStepsBetweenThumbs"),
                );
                const next = moveThumbAt(
                    values,
                    index,
                    high,
                    prop("min"),
                    prop("max"),
                    prop("step"),
                    prop("minStepsBetweenThumbs"),
                );
                if (sameNumbers(values, next)) return;
                context.set("value", next);
                prop("onValueChangeEnd")?.({ value: [...next] });
            },
            invokeOnChangeEnd({ context, prop }) {
                prop("onValueChangeEnd")?.({
                    value: [...context.get("value")],
                });
            },
            syncFieldsetDisabled({ context, event }) {
                if (event.type !== "FIELDSET.DISABLED_CHANGE") return;
                context.set("fieldsetDisabled", event.disabled);
            },
        },
    },
});
