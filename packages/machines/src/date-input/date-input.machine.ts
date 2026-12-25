import { CalendarDate } from "@internationalized/date";
import { createMachine } from "@pureform/fsm-core";

import type {
    DateInputSchema,
    DateSegment,
    DateValue,
    EditableSegmentType,
    PartialDateFields,
} from "./date-input.types";

const daysInMonth = (year: number, month: number): number =>
    new Date(Date.UTC(year, month, 0)).getUTCDate();

const toFields = (date: DateValue | undefined): PartialDateFields =>
    date ? { month: date.month, day: date.day, year: date.year } : {};

const normalizePartialFields = (
    fields: PartialDateFields,
): PartialDateFields => {
    if (fields.day !== undefined && fields.month !== undefined) {
        const md = daysInMonth(fields.year ?? 2024, fields.month);
        if (fields.day > md) {
            return { ...fields, day: md };
        }
    }
    return fields;
};

const isDateAllowed = (
    date: DateValue,
    min: DateValue | undefined,
    max: DateValue | undefined,
    isDateUnavailable: ((date: DateValue) => boolean) | undefined,
): boolean => {
    if (min && date.compare(min) < 0) return false;
    if (max && date.compare(max) > 0) return false;
    if (isDateUnavailable?.(date)) return false;
    return true;
};

const valueKey = (
    values: readonly (DateValue | undefined)[] | undefined,
): string | undefined =>
    values === undefined
        ? undefined
        : values.map((v) => (v ? v.toString().slice(0, 10) : "")).join("|");

const buildDate = (fields: PartialDateFields): CalendarDate | undefined => {
    if (
        fields.year === undefined ||
        fields.month === undefined ||
        fields.day === undefined
    ) {
        return undefined;
    }
    if (fields.year < 1 || fields.year > 9999) return undefined;
    if (fields.month < 1 || fields.month > 12) return undefined;
    const maxDay = daysInMonth(fields.year, fields.month);
    const day = Math.min(Math.max(1, fields.day), maxDay);
    return new CalendarDate(fields.year, fields.month, day);
};

const pad2 = (n: number): string => String(n).padStart(2, "0");
const pad4 = (n: number): string => String(n).padStart(4, "0");

export function computeSegments(
    locale: string,
    date: DateValue | undefined,
    partial: PartialDateFields | undefined,
    active?: {
        readonly index: number;
        readonly activeSegment: string | null;
        readonly digitBuffer: string;
    },
): readonly DateSegment[] {
    const fields: PartialDateFields = date ? toFields(date) : (partial ?? {});
    const parts = new Intl.DateTimeFormat(locale, {
        calendar: "gregory",
        timeZone: "UTC",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(new Date(Date.UTC(2026, 7, 17)));

    const maxDay =
        fields.year !== undefined && fields.month !== undefined
            ? daysInMonth(fields.year, fields.month)
            : fields.month !== undefined
              ? daysInMonth(2024, fields.month)
              : 31;

    const bufferFor = (type: EditableSegmentType): string | undefined =>
        active &&
        active.digitBuffer !== "" &&
        active.activeSegment === `${active.index}:${type}`
            ? active.digitBuffer
            : undefined;

    const segments: DateSegment[] = [];
    for (const part of parts) {
        if (part.type === "month") {
            const val = fields.month;
            const buf = bufferFor("month");
            segments.push({
                type: "month",
                text: buf ?? (val !== undefined ? pad2(val) : "mm"),
                value: val,
                minValue: 1,
                maxValue: 12,
                placeholder: "mm",
                isPlaceholder: buf === undefined && val === undefined,
                isEditable: true,
            });
        } else if (part.type === "day") {
            const val = fields.day;
            const buf = bufferFor("day");
            segments.push({
                type: "day",
                text: buf ?? (val !== undefined ? pad2(val) : "dd"),
                value: val,
                minValue: 1,
                maxValue: maxDay,
                placeholder: "dd",
                isPlaceholder: buf === undefined && val === undefined,
                isEditable: true,
            });
        } else if (part.type === "year") {
            const val = fields.year;
            const buf = bufferFor("year");
            segments.push({
                type: "year",
                text: buf ?? (val !== undefined ? pad4(val) : "yyyy"),
                value: val,
                minValue: 1,
                maxValue: 9999,
                placeholder: "yyyy",
                isPlaceholder: buf === undefined && val === undefined,
                isEditable: true,
            });
        } else if (part.type === "literal") {
            segments.push({
                type: "literal",
                text: part.value,
                placeholder: part.value,
                isPlaceholder: false,
                isEditable: false,
            });
        }
    }
    return segments;
}

const segmentBounds = (
    segmentType: EditableSegmentType,
    fields: PartialDateFields,
): { min: number; max: number; maxDigits: number } => {
    if (segmentType === "month") return { min: 1, max: 12, maxDigits: 2 };
    if (segmentType === "day") {
        const max =
            fields.year !== undefined && fields.month !== undefined
                ? daysInMonth(fields.year, fields.month)
                : fields.month !== undefined
                  ? daysInMonth(2024, fields.month)
                  : 31;
        return { min: 1, max, maxDigits: 2 };
    }
    return { min: 1, max: 9999, maxDigits: 4 };
};

export function shouldAutoAdvance(
    segmentType: EditableSegmentType,
    buffer: string,
    fields: PartialDateFields,
): boolean {
    const { max, maxDigits } = segmentBounds(segmentType, fields);
    if (buffer.length >= maxDigits) return true;
    const numeric = Number.parseInt(buffer, 10);
    if (Number.isNaN(numeric)) return false;
    return numeric * 10 > max;
}

const formatIsoList = (
    values: readonly (DateValue | undefined)[],
): readonly string[] => values.map((v) => (v ? v.toString().slice(0, 10) : ""));

const emitChange = (
    prop: <K extends keyof DateInputSchema["props"]>(
        key: K,
    ) => DateInputSchema["props"][K],
    values: readonly (DateValue | undefined)[],
) => {
    prop("onValueChange")?.({
        value: values as readonly DateValue[],
        valueAsString: formatIsoList(values),
    });
};

export const machine = createMachine<DateInputSchema>({
    props({ props }) {
        return {
            id: "",
            dir: "ltr",
            locale: "en-US",
            selectionMode: "single",
            defaultValue: [],
            ...props,
        };
    },

    refs({ prop }) {
        return {
            initialValue: prop("defaultValue") ?? [],
            lastClearedKey: null,
        };
    },

    context({ bindable, prop }) {
        const initial = prop("value") ?? prop("defaultValue") ?? [];
        return {
            value: bindable<readonly (DateValue | undefined)[]>(() => ({
                defaultValue: prop("defaultValue") ?? [],
                value: prop("value"),
            })),
            partials: bindable<readonly PartialDateFields[]>(() => ({
                defaultValue: initial.map(toFields),
            })),
            digitBuffer: bindable<string>(() => ({
                defaultValue: "",
            })),
            activeSegment: bindable<string | null>(() => ({
                defaultValue: null,
            })),
            fieldsetDisabled: bindable<boolean>(() => ({
                defaultValue: false,
            })),
        };
    },

    watch({ track, prop, context, refs }) {
        track(
            () => [valueKey(prop("value"))],
            () => {
                const controlled = prop("value");
                if (controlled === undefined) return;
                const key = valueKey(controlled) ?? "";
                const clearedKey = refs.get("lastClearedKey");
                refs.set("lastClearedKey", null);
                if (clearedKey !== null && key === clearedKey) return;
                context.set("partials", controlled.map(toFields));
                context.set("digitBuffer", "");
            },
        );
    },

    initialState() {
        return "idle";
    },

    on: {
        "FIELDSET.DISABLED_CHANGE": {
            actions: ["setFieldsetDisabled"],
        },
        "FORM.RESET": {
            actions: ["resetValue"],
        },
        "VALUE.SET": {
            actions: ["setValue"],
        },
    },

    states: {
        idle: {
            on: {
                "SEGMENT.FOCUS": {
                    target: "focused",
                    actions: ["focusSegment"],
                },
                "SEGMENT.TYPE_DIGIT": {
                    guard: "isInteractive",
                    actions: ["typeDigit"],
                },
                "SEGMENT.STEP": {
                    guard: "isInteractive",
                    actions: ["stepSegment"],
                },
                "SEGMENT.SET_BOUND": {
                    guard: "isInteractive",
                    actions: ["setSegmentBound"],
                },
                "SEGMENT.CLEAR": {
                    guard: "isInteractive",
                    actions: ["clearSegment"],
                },
            },
        },

        focused: {
            on: {
                "SEGMENT.FOCUS": {
                    actions: ["focusSegment"],
                },
                "SEGMENT.BLUR": {
                    target: "idle",
                    actions: ["blurSegment"],
                },
                "SEGMENT.TYPE_DIGIT": {
                    guard: "isInteractive",
                    actions: ["typeDigit"],
                },
                "SEGMENT.STEP": {
                    guard: "isInteractive",
                    actions: ["stepSegment"],
                },
                "SEGMENT.SET_BOUND": {
                    guard: "isInteractive",
                    actions: ["setSegmentBound"],
                },
                "SEGMENT.CLEAR": {
                    guard: "isInteractive",
                    actions: ["clearSegment"],
                },
            },
        },
    },

    implementations: {
        effects: {},
        guards: {
            isInteractive({ prop, context }) {
                return (
                    !prop("disabled") &&
                    !context.get("fieldsetDisabled") &&
                    !prop("readOnly")
                );
            },
        },

        actions: {
            setFieldsetDisabled({ context, event }) {
                if (event.type !== "FIELDSET.DISABLED_CHANGE") return;
                context.set("fieldsetDisabled", event.disabled);
            },

            resetValue({ context, refs, prop }) {
                const initial = refs.get("initialValue");
                refs.set("lastClearedKey", null);
                context.set("value", initial);
                context.set("partials", initial.map(toFields));
                context.set("digitBuffer", "");
                emitChange(prop, initial);
            },

            setValue({ context, refs, prop, event }) {
                if (event.type !== "VALUE.SET") return;
                refs.set("lastClearedKey", null);
                context.set("value", event.value);
                context.set("partials", event.value.map(toFields));
                context.set("digitBuffer", "");
                emitChange(prop, event.value);
            },

            focusSegment({ context, event }) {
                if (event.type !== "SEGMENT.FOCUS") return;
                const key = `${event.index}:${event.segmentType}`;
                if (context.get("activeSegment") !== key) {
                    context.set("activeSegment", key);
                    context.set("digitBuffer", "");
                }
            },

            blurSegment({ context }) {
                context.set("activeSegment", null);
                context.set("digitBuffer", "");
            },

            typeDigit({ context, refs, prop, event }) {
                if (event.type !== "SEGMENT.TYPE_DIGIT") return;
                refs.set("lastClearedKey", null);
                const key = `${event.index}:${event.segmentType}`;
                const prevKey = context.get("activeSegment");
                const prevBuf =
                    prevKey === key ? context.get("digitBuffer") : "";
                const values = [...context.get("value")];
                const partials = [...context.get("partials")];
                const currentFields: PartialDateFields =
                    values[event.index] !== undefined
                        ? toFields(values[event.index])
                        : (partials[event.index] ?? {});

                const { min, max, maxDigits } = segmentBounds(
                    event.segmentType,
                    currentFields,
                );

                let nextBuf = prevBuf + event.digit;
                if (nextBuf.length > maxDigits) {
                    nextBuf = event.digit;
                }
                let parsed = Number.parseInt(nextBuf, 10);
                if (parsed > max) {
                    nextBuf = event.digit;
                    parsed = Number.parseInt(nextBuf, 10);
                }

                context.set("activeSegment", key);
                context.set("digitBuffer", nextBuf);

                const effectiveValue =
                    nextBuf.length < maxDigits && parsed === 0
                        ? undefined
                        : Math.min(max, Math.max(min, parsed));

                const nextFields = normalizePartialFields({
                    ...currentFields,
                    [event.segmentType]:
                        effectiveValue ?? currentFields[event.segmentType],
                });
                partials[event.index] = nextFields;
                context.set("partials", partials);

                const built = buildDate(nextFields);
                if (built) {
                    if (
                        !isDateAllowed(
                            built,
                            prop("min"),
                            prop("max"),
                            prop("isDateUnavailable"),
                        )
                    ) {
                        return;
                    }
                    const prevBuilt = values[event.index];
                    values[event.index] = built;
                    if (!prevBuilt || prevBuilt.compare(built) !== 0) {
                        refs.set("lastClearedKey", valueKey(values) ?? "");
                        context.set("value", values);
                        emitChange(prop, values);
                    }
                }
            },

            stepSegment({ context, refs, prop, event }) {
                if (event.type !== "SEGMENT.STEP") return;
                refs.set("lastClearedKey", null);
                context.set("digitBuffer", "");
                const values = [...context.get("value")];
                const partials = [...context.get("partials")];
                const currentFields: PartialDateFields =
                    values[event.index] !== undefined
                        ? toFields(values[event.index])
                        : (partials[event.index] ?? {});
                const { min, max } = segmentBounds(
                    event.segmentType,
                    currentFields,
                );
                const now = new Date();
                const fallback =
                    event.segmentType === "year"
                        ? now.getFullYear()
                        : event.segmentType === "month"
                          ? now.getMonth() + 1
                          : now.getDate();
                const cur = currentFields[event.segmentType];
                let nextVal: number;
                if (cur === undefined) {
                    nextVal = Math.min(max, Math.max(min, fallback));
                } else {
                    nextVal = cur + event.delta;
                    if (nextVal > max) nextVal = min;
                    if (nextVal < min) nextVal = max;
                }
                const nextFields = normalizePartialFields({
                    ...currentFields,
                    [event.segmentType]: nextVal,
                });

                const built = buildDate(nextFields);
                if (
                    built &&
                    !isDateAllowed(
                        built,
                        prop("min"),
                        prop("max"),
                        prop("isDateUnavailable"),
                    )
                ) {
                    return;
                }

                partials[event.index] = nextFields;
                context.set("partials", partials);

                if (built) {
                    values[event.index] = built;
                    context.set("value", values);
                    emitChange(prop, values);
                }
            },

            setSegmentBound({ context, refs, prop, event }) {
                if (event.type !== "SEGMENT.SET_BOUND") return;
                refs.set("lastClearedKey", null);
                context.set("digitBuffer", "");
                const values = [...context.get("value")];
                const partials = [...context.get("partials")];
                const currentFields: PartialDateFields =
                    values[event.index] !== undefined
                        ? toFields(values[event.index])
                        : (partials[event.index] ?? {});
                const { min, max } = segmentBounds(
                    event.segmentType,
                    currentFields,
                );
                const nextFields = normalizePartialFields({
                    ...currentFields,
                    [event.segmentType]: event.bound === "min" ? min : max,
                });

                const built = buildDate(nextFields);
                if (
                    built &&
                    !isDateAllowed(
                        built,
                        prop("min"),
                        prop("max"),
                        prop("isDateUnavailable"),
                    )
                ) {
                    return;
                }

                partials[event.index] = nextFields;
                context.set("partials", partials);

                if (built) {
                    values[event.index] = built;
                    context.set("value", values);
                    emitChange(prop, values);
                }
            },

            clearSegment({ context, refs, prop, event }) {
                if (event.type !== "SEGMENT.CLEAR") return;
                context.set("digitBuffer", "");
                const values = [...context.get("value")];
                const partials = [...context.get("partials")];
                const currentFields: PartialDateFields =
                    values[event.index] !== undefined
                        ? toFields(values[event.index])
                        : (partials[event.index] ?? {});
                const nextFields: PartialDateFields = {
                    ...currentFields,
                    [event.segmentType]: undefined,
                };
                partials[event.index] = nextFields;
                context.set("partials", partials);

                if (values[event.index] !== undefined) {
                    values[event.index] = undefined;
                    refs.set("lastClearedKey", valueKey(values) ?? null);
                    context.set("value", values);
                    emitChange(prop, values);
                }
            },
        },
    },
});
