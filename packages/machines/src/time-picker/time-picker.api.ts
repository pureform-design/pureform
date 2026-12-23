import {
    dialLabels,
    dialLabelSelected,
    displayValue,
    formatTime,
    parseTime,
    periodOf,
    spokenTime,
    stepTime,
    viewValue,
} from "./time-picker.time";
import type { Time, TimeView } from "./time-picker.time";
import type {
    DialLabelState,
    ScrollItemState,
    TimePickerApi,
    TimePickerService,
} from "./time-picker.types";

export function createApi(service: TimePickerService): TimePickerApi {
    const time = service.context.get("value");
    const view = service.context.get("view");
    const cycle = service.computed("hourCycle");
    const translations = service.computed("translations");
    const periodNames = service.computed("periods");
    const disabled = Boolean(service.prop("disabled"));
    const readOnly = Boolean(service.prop("readOnly"));
    const interactive = service.computed("interactive");
    const period = periodOf(time.hour);
    const spokenValue = spokenTime(time, cycle, service.prop("locale"));
    const dragging = service.state.matches("dragging");

    const setTime = (next: Time) =>
        service.send({ type: "VALUE.SET", time: next });

    const labels: readonly DialLabelState[] = dialLabels(view, cycle).map(
        (label) => ({
            ...label,
            selected: dialLabelSelected(label, time, view, cycle),
        }),
    );

    const scrollItems = (of: TimeView): readonly ScrollItemState[] =>
        ([-1, 0, 1] as const).map((offset) => {
            const at = stepTime(time, of, offset, cycle);
            return {
                value: viewValue(at, of, cycle),
                text: displayValue(at, of, cycle),
                offset,
            };
        });

    return {
        time,
        value: formatTime(time),
        view,
        hourCycle: cycle,
        period,
        periodNames,
        translations,
        spokenValue,
        disabled,
        readOnly,
        interactive,
        dragging,
        dialLabels: labels,
        scrollItems,
        setTime,
        setValue(value) {
            const next = parseTime(value);
            if (next) setTime(next);
        },
        setView(next) {
            service.send({ type: "VIEW.SET", view: next });
        },
        setPeriod(next) {
            service.send({ type: "PERIOD.SET", period: next });
        },
    };
}
