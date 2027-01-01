import type { ProgressApi, ProgressService } from "./progress.types";

export function createProgressApi(service: ProgressService): ProgressApi {
    const id = service.prop("id");
    const customIds = service.prop("ids");
    const value = service.context.get("value");
    const min = service.prop("min");
    const max = service.prop("max");
    const percent = service.computed("percent");
    const percentAsString = service.computed("percentAsString");
    const isIndeterminate = service.computed("isIndeterminate");
    const isComplete = service.computed("isComplete");
    const state = service.computed("state");
    const translations = service.prop("translations");

    const valueText =
        translations?.value?.({ value, min, max, percent }) ??
        (isIndeterminate ? "loading" : percentAsString);

    return {
        value,
        min,
        max,
        percent,
        percentAsString,
        valueText,
        isIndeterminate,
        isComplete,
        state,
        orientation: service.prop("orientation"),
        dir: service.prop("dir"),
        ids: {
            root: customIds.root ?? `progress:${id}`,
            track: customIds.track ?? `progress:${id}:track`,
            label: customIds.label ?? `progress:${id}:label`,
            valueText: customIds.valueText ?? `progress:${id}:value-text`,
            circle: customIds.circle ?? `progress:${id}:circle`,
        },
        setValue(next) {
            service.send({ type: "VALUE.SET", value: next });
        },
        setToMin() {
            service.send({ type: "VALUE.SET_MIN" });
        },
        setToMax() {
            service.send({ type: "VALUE.SET_MAX" });
        },
    };
}
