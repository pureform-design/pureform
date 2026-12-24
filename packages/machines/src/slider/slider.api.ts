import { snapSliderValue, thumbBounds } from "./slider.machine";
import type { SliderApi, SliderService } from "./slider.types";

/** Creates the pure, platform-agnostic slider API from a running service. */
export function createApi(service: SliderService): SliderApi {
    const { state, context, send, prop, computed } = service;
    const value = context.get("value");
    const focusedIndex = context.get("focusedIndex");
    const dragging = state.matches("dragging");
    const focused = state.matches("focus") || dragging;
    const disabled = computed("isDisabled");
    const interactive = computed("isInteractive");
    const min = prop("min");
    const max = prop("max");
    const step = prop("step");
    const minStepsBetweenThumbs = prop("minStepsBetweenThumbs");

    const percentOf = (v: number): number =>
        max > min
            ? ((Math.min(Math.max(v, min), max) - min) / (max - min)) * 100
            : 0;

    const percents = value.map(percentOf);

    return {
        value,
        dragging,
        focused,
        focusedIndex,
        disabled,
        interactive,
        percents,
        percentOf,
        getThumbPercent: (index) => percents[index] ?? 0,
        getPercentValue: (percent) => {
            const clamped = Math.min(100, Math.max(0, percent));
            const raw = min + (clamped / 100) * (max - min);
            return snapSliderValue(raw, min, max, step);
        },
        getThumbMin: (index) =>
            thumbBounds(value, index, min, max, step, minStepsBetweenThumbs)
                .low,
        getThumbMax: (index) =>
            thumbBounds(value, index, min, max, step, minStepsBetweenThumbs)
                .high,
        getThumbValue: (index) => value[index] ?? min,
        setValue: (next) => send({ type: "VALUE.SET", value: next }),
        setThumbValue: (index, next) =>
            send({ type: "THUMB_VALUE.SET", index, value: next }),
        increment: (index, delta) =>
            send({ type: "INCREMENT", index, step: delta }),
        decrement: (index, delta) =>
            send({ type: "DECREMENT", index, step: delta }),
        focus: (index = 0) => send({ type: "FOCUS", index }),
        blur: () => send({ type: "BLUR" }),
        startDrag: (val, index) =>
            send({ type: "POINTER.DOWN", value: val, index }),
        moveDrag: (val) => send({ type: "POINTER.MOVE", value: val }),
        endDrag: () => send({ type: "POINTER.UP" }),
    };
}
