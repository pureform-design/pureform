import {
    CalendarDate,
    CalendarDateTime,
    parseDate,
    parseDateTime,
    parseZonedDateTime,
    toZoned,
    type ZonedDateTime,
} from "@internationalized/date";
import { createMachine } from "@pureform/fsm-core";

import type {
    DateInputGranularity,
    DateInputSchema,
    DateSegment,
    DateValue,
    EditableSegmentType,
    IntlTranslations,
    PartialDateFields,
} from "./date-input.types";

const daysInMonth = (year: number, month: number): number =>
    new Date(Date.UTC(year, month, 0)).getUTCDate();

export const hasTime = (
    date: DateValue,
): date is CalendarDateTime | ZonedDateTime => "hour" in date;

export const hasZone = (date: DateValue): date is ZonedDateTime =>
    "timeZone" in date;

export function resolveHourCycle(locale: string, hourCycle?: 12 | 24): 12 | 24 {
    if (hourCycle === 12 || hourCycle === 24) return hourCycle;
    const resolved = new Intl.DateTimeFormat(locale, {
        hour: "numeric",
    }).resolvedOptions().hourCycle;
    return resolved === "h11" || resolved === "h12" ? 12 : 24;
}

const getDayPeriodLabels = (locale: string): { am: string; pm: string } => {
    const fmt = new Intl.DateTimeFormat(locale, {
        timeZone: "UTC",
        hour: "numeric",
        hour12: true,
    });
    const am =
        fmt
            .formatToParts(new Date(Date.UTC(2026, 7, 17, 9, 0, 0)))
            .find((p) => p.type === "dayPeriod")?.value ?? "AM";
    const pm =
        fmt
            .formatToParts(new Date(Date.UTC(2026, 7, 17, 15, 0, 0)))
            .find((p) => p.type === "dayPeriod")?.value ?? "PM";
    return { am, pm };
};

const toFields = (date: DateValue | undefined): PartialDateFields => {
    if (!date) return {};
    const base: PartialDateFields = {
        month: date.month,
        day: date.day,
        year: date.year,
    };
    if (hasTime(date)) {
        return {
            ...base,
            hour: date.hour,
            minute: date.minute,
            second: date.second,
            dayPeriod: date.hour >= 12 ? "PM" : "AM",
            ...(hasZone(date) ? { timeZone: date.timeZone } : {}),
        };
    }
    return base;
};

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

export const parse = (value: string): DateValue => {
    const bracketIndex = value.indexOf("[");
    const dateTimePart =
        bracketIndex === -1 ? value : value.slice(0, bracketIndex);
    const tIndex = dateTimePart.indexOf("T");
    if (tIndex !== -1) {
        // Validate the ISO calendar date prefix strictly (rejects e.g. day 00).
        parseDate(dateTimePart.slice(0, tIndex));
    }
    if (bracketIndex !== -1) return parseZonedDateTime(value);
    if (tIndex !== -1) return parseDateTime(value);
    return parseDate(value);
};

export const formatValueAsString = (value: DateValue | undefined): string => {
    if (!value) return "";
    return hasTime(value) ? value.toString() : value.toString().slice(0, 10);
};

const valueKey = (
    values: readonly (DateValue | undefined)[] | undefined,
): string | undefined =>
    values === undefined
        ? undefined
        : values.map((v) => formatValueAsString(v)).join("|");

const createDefaultPlaceholder = (
    granularity: DateInputGranularity,
): DateValue => {
    const now = new Date();
    if (granularity === "day") {
        return new CalendarDate(
            now.getFullYear(),
            now.getMonth() + 1,
            now.getDate(),
        );
    }
    return new CalendarDateTime(
        now.getFullYear(),
        now.getMonth() + 1,
        now.getDate(),
        0,
        0,
        0,
    );
};

const buildDate = (
    fields: PartialDateFields,
    granularity: DateInputGranularity,
    referenceValue?: DateValue,
    placeholderValue?: DateValue,
    hourCycle?: 12 | 24,
): DateValue | undefined => {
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

    if (
        granularity !== "day" &&
        hourCycle === 12 &&
        fields.dayPeriod === undefined
    ) {
        return undefined;
    }
    if (granularity === "hour" && fields.hour === undefined) return undefined;
    if (
        granularity === "minute" &&
        (fields.hour === undefined || fields.minute === undefined)
    ) {
        return undefined;
    }
    if (
        granularity === "second" &&
        (fields.hour === undefined ||
            fields.minute === undefined ||
            fields.second === undefined)
    ) {
        return undefined;
    }

    const refTime =
        referenceValue && hasTime(referenceValue)
            ? referenceValue
            : placeholderValue && hasTime(placeholderValue)
              ? placeholderValue
              : undefined;
    const tz =
        fields.timeZone ??
        (referenceValue && hasZone(referenceValue)
            ? referenceValue.timeZone
            : placeholderValue && hasZone(placeholderValue)
              ? placeholderValue.timeZone
              : undefined);

    const needsTime =
        granularity !== "day" ||
        (referenceValue !== undefined && hasTime(referenceValue));

    if (!needsTime) {
        return new CalendarDate(fields.year, fields.month, day);
    }

    const clampedHour = Math.min(
        23,
        Math.max(0, fields.hour ?? refTime?.hour ?? 0),
    );
    const clampedMinute = Math.min(
        59,
        Math.max(0, fields.minute ?? refTime?.minute ?? 0),
    );
    const clampedSecond = Math.min(
        59,
        Math.max(0, fields.second ?? refTime?.second ?? 0),
    );
    const clampedMillisecond = refTime?.millisecond ?? 0;
    const dt = new CalendarDateTime(
        fields.year,
        fields.month,
        day,
        clampedHour,
        clampedMinute,
        clampedSecond,
        clampedMillisecond,
    );

    if (tz) {
        if (
            referenceValue &&
            hasZone(referenceValue) &&
            referenceValue.timeZone === tz
        ) {
            const sameWallTime = (
                a: {
                    readonly year: number;
                    readonly month: number;
                    readonly day: number;
                    readonly hour: number;
                    readonly minute: number;
                    readonly second: number;
                },
                b: CalendarDateTime,
            ) =>
                a.year === b.year &&
                a.month === b.month &&
                a.day === b.day &&
                a.hour === b.hour &&
                a.minute === b.minute &&
                a.second === b.second;

            if (sameWallTime(referenceValue, dt)) {
                return referenceValue;
            }
            const earlier = toZoned(dt, tz, "earlier");
            const later = toZoned(dt, tz, "later");
            const earlierMatches = sameWallTime(earlier, dt);
            const laterMatches = sameWallTime(later, dt);
            if (earlierMatches && earlier.offset === referenceValue.offset) {
                return earlier;
            }
            if (laterMatches && later.offset === referenceValue.offset) {
                return later;
            }
            if (!earlierMatches && !laterMatches) {
                if (later.offset === referenceValue.offset) return earlier;
                if (earlier.offset === referenceValue.offset) return later;
            }
        }
        return toZoned(dt, tz);
    }
    return dt;
};

const pad2 = (n: number): string => String(n).padStart(2, "0");
const pad4 = (n: number): string => String(n).padStart(4, "0");

const formatNumber = (n: number, forceLeadingZeros: boolean): string =>
    forceLeadingZeros ? pad2(n) : String(n);

const DEFAULT_PLACEHOLDERS: Record<EditableSegmentType, string> = {
    month: "mm",
    day: "dd",
    year: "yyyy",
    hour: "hh",
    minute: "mm",
    second: "ss",
    dayPeriod: "aa",
};

const resolvePlaceholders = (
    locale: string,
    translations?: IntlTranslations,
): Record<EditableSegmentType, string> => {
    const custom =
        typeof translations?.placeholder === "function"
            ? translations.placeholder(locale)
            : translations?.placeholder;
    return custom
        ? { ...DEFAULT_PLACEHOLDERS, ...custom }
        : DEFAULT_PLACEHOLDERS;
};

export function createDateFormatter(options: {
    readonly locale: string;
    readonly granularity?: DateInputGranularity | undefined;
    readonly hourCycle?: 12 | 24 | undefined;
    readonly hideTimeZone?: boolean | undefined;
    readonly shouldForceLeadingZeros?: boolean | undefined;
    readonly timeZone?: string | undefined;
    readonly showTimeZone?: boolean | undefined;
}): Intl.DateTimeFormat {
    const granularity = options.granularity ?? "day";
    const forceLeadingZeros = options.shouldForceLeadingZeros !== false;
    const hourCycle = resolveHourCycle(options.locale, options.hourCycle);
    const fmtOpts: Intl.DateTimeFormatOptions = {
        calendar: "gregory",
        timeZone: options.timeZone ?? "UTC",
        year: "numeric",
        month: forceLeadingZeros ? "2-digit" : "numeric",
        day: forceLeadingZeros ? "2-digit" : "numeric",
    };
    if (granularity !== "day") {
        fmtOpts.hour = forceLeadingZeros ? "2-digit" : "numeric";
        fmtOpts.hour12 = hourCycle === 12;
        if (granularity === "minute" || granularity === "second") {
            fmtOpts.minute = "2-digit";
        }
        if (granularity === "second") {
            fmtOpts.second = "2-digit";
        }
        if (options.showTimeZone && !options.hideTimeZone) {
            fmtOpts.timeZoneName = "short";
        }
    }
    return new Intl.DateTimeFormat(options.locale, fmtOpts);
}

export interface ComputeSegmentsOptions {
    readonly granularity?: DateInputGranularity | undefined;
    readonly hourCycle?: 12 | 24 | undefined;
    readonly hideTimeZone?: boolean | undefined;
    readonly shouldForceLeadingZeros?: boolean | undefined;
    readonly timeZone?: string | undefined;
    readonly placeholderValue?: DateValue | undefined;
    readonly translations?: IntlTranslations | undefined;
}

export const resolveCurrentFields = (
    existing: DateValue | undefined,
    partial: PartialDateFields | undefined,
    granularity: DateInputGranularity,
): PartialDateFields => {
    if (existing === undefined) return partial ?? {};
    if (granularity !== "day" && !hasTime(existing) && partial) {
        return { ...toFields(existing), ...partial };
    }
    return toFields(existing);
};

export function computeSegments(
    locale: string,
    date: DateValue | undefined,
    partial: PartialDateFields | undefined,
    active?: {
        readonly index: number;
        readonly activeSegment: string | null;
        readonly digitBuffer: string;
    },
    options?: ComputeSegmentsOptions,
): readonly DateSegment[] {
    const granularity = options?.granularity ?? "day";
    const fields: PartialDateFields = resolveCurrentFields(
        date,
        partial,
        granularity,
    );
    const forceLeadingZeros = options?.shouldForceLeadingZeros !== false;
    const hourCycle = resolveHourCycle(locale, options?.hourCycle);
    const tz =
        (date && hasZone(date) ? date.timeZone : undefined) ??
        fields.timeZone ??
        (options?.placeholderValue && hasZone(options.placeholderValue)
            ? options.placeholderValue.timeZone
            : undefined);
    const showTimeZone = Boolean(
        tz && !options?.hideTimeZone && granularity !== "day",
    );

    const formatter = createDateFormatter({
        locale,
        granularity,
        hourCycle,
        hideTimeZone: options?.hideTimeZone,
        shouldForceLeadingZeros: forceLeadingZeros,
        timeZone: showTimeZone ? tz : "UTC",
        showTimeZone,
    });

    const computeSampleDate = (): Date => {
        if (date && hasZone(date)) {
            return date.toDate();
        }
        if (showTimeZone && tz) {
            const ph = options?.placeholderValue;
            const y = fields.year ?? ph?.year ?? 2026;
            const m = fields.month ?? ph?.month ?? 8;
            const d = Math.min(fields.day ?? ph?.day ?? 17, daysInMonth(y, m));
            const h = fields.hour ?? (ph && hasTime(ph) ? ph.hour : 14);
            const min = fields.minute ?? (ph && hasTime(ph) ? ph.minute : 30);
            const sec = fields.second ?? (ph && hasTime(ph) ? ph.second : 45);
            return toZoned(
                new CalendarDateTime(y, m, d, h, min, sec),
                tz,
            ).toDate();
        }
        return new Date(Date.UTC(2026, 7, 17, 14, 30, 45));
    };
    const sampleDate = computeSampleDate();
    const parts = formatter.formatToParts(sampleDate);
    const placeholders = resolvePlaceholders(locale, options?.translations);
    const periodLabels = getDayPeriodLabels(locale);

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
                text:
                    buf ??
                    (val !== undefined
                        ? formatNumber(val, forceLeadingZeros)
                        : placeholders.month),
                value: val,
                minValue: 1,
                maxValue: 12,
                placeholder: placeholders.month,
                isPlaceholder: buf === undefined && val === undefined,
                isEditable: true,
            });
        } else if (part.type === "day") {
            const val = fields.day;
            const buf = bufferFor("day");
            segments.push({
                type: "day",
                text:
                    buf ??
                    (val !== undefined
                        ? formatNumber(val, forceLeadingZeros)
                        : placeholders.day),
                value: val,
                minValue: 1,
                maxValue: maxDay,
                placeholder: placeholders.day,
                isPlaceholder: buf === undefined && val === undefined,
                isEditable: true,
            });
        } else if (part.type === "year") {
            const val = fields.year;
            const buf = bufferFor("year");
            segments.push({
                type: "year",
                text:
                    buf ?? (val !== undefined ? pad4(val) : placeholders.year),
                value: val,
                minValue: 1,
                maxValue: 9999,
                placeholder: placeholders.year,
                isPlaceholder: buf === undefined && val === undefined,
                isEditable: true,
            });
        } else if (part.type === "hour") {
            const rawHour = fields.hour;
            const displayVal =
                rawHour === undefined
                    ? undefined
                    : hourCycle === 12
                      ? rawHour % 12 === 0
                          ? 12
                          : rawHour % 12
                      : rawHour;
            const buf = bufferFor("hour");
            segments.push({
                type: "hour",
                text:
                    buf ??
                    (displayVal !== undefined
                        ? formatNumber(displayVal, forceLeadingZeros)
                        : placeholders.hour),
                value: displayVal,
                minValue: hourCycle === 12 ? 1 : 0,
                maxValue: hourCycle === 12 ? 12 : 23,
                placeholder: placeholders.hour,
                isPlaceholder: buf === undefined && displayVal === undefined,
                isEditable: true,
            });
        } else if (part.type === "minute") {
            const val = fields.minute;
            const buf = bufferFor("minute");
            segments.push({
                type: "minute",
                text:
                    buf ??
                    (val !== undefined ? pad2(val) : placeholders.minute),
                value: val,
                minValue: 0,
                maxValue: 59,
                placeholder: placeholders.minute,
                isPlaceholder: buf === undefined && val === undefined,
                isEditable: true,
            });
        } else if (part.type === "second") {
            const val = fields.second;
            const buf = bufferFor("second");
            segments.push({
                type: "second",
                text:
                    buf ??
                    (val !== undefined ? pad2(val) : placeholders.second),
                value: val,
                minValue: 0,
                maxValue: 59,
                placeholder: placeholders.second,
                isPlaceholder: buf === undefined && val === undefined,
                isEditable: true,
            });
        } else if (part.type === "dayPeriod") {
            const period = fields.dayPeriod;
            segments.push({
                type: "dayPeriod",
                text:
                    period === "AM"
                        ? periodLabels.am
                        : period === "PM"
                          ? periodLabels.pm
                          : placeholders.dayPeriod,
                value: period === "AM" ? 0 : period === "PM" ? 1 : undefined,
                minValue: 0,
                maxValue: 1,
                placeholder: placeholders.dayPeriod,
                isPlaceholder: period === undefined,
                isEditable: true,
            });
        } else if (part.type === "timeZoneName") {
            segments.push({
                type: "timeZoneName",
                text: part.value,
                placeholder: part.value,
                isPlaceholder: false,
                isEditable: false,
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
    hourCycle: 12 | 24 = 24,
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
    if (segmentType === "hour") {
        return hourCycle === 12
            ? { min: 1, max: 12, maxDigits: 2 }
            : { min: 0, max: 23, maxDigits: 2 };
    }
    if (segmentType === "minute" || segmentType === "second") {
        return { min: 0, max: 59, maxDigits: 2 };
    }
    if (segmentType === "dayPeriod") {
        return { min: 0, max: 1, maxDigits: 1 };
    }
    return { min: 1, max: 9999, maxDigits: 4 };
};

export function shouldAutoAdvance(
    segmentType: EditableSegmentType,
    buffer: string,
    fields: PartialDateFields,
    hourCycle: 12 | 24 = 24,
): boolean {
    if (segmentType === "dayPeriod") return false;
    const { max, maxDigits } = segmentBounds(segmentType, fields, hourCycle);
    if (buffer.length >= maxDigits) return true;
    const numeric = Number.parseInt(buffer, 10);
    if (Number.isNaN(numeric)) return false;
    return numeric * 10 > max;
}

const formatIsoList = (
    values: readonly (DateValue | undefined)[],
): readonly string[] => values.map((v) => formatValueAsString(v));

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

const to24Hour = (displayHour: number, period: "AM" | "PM"): number => {
    if (period === "AM") {
        return displayHour === 12 ? 0 : displayHour;
    }
    return displayHour === 12 ? 12 : displayHour + 12;
};

export const machine = createMachine<DateInputSchema>({
    props({ props }) {
        return {
            id: "",
            dir: "ltr",
            locale: "en-US",
            selectionMode: "single",
            granularity: "day",
            hideTimeZone: false,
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
        const granularity = prop("granularity") ?? "day";
        const defaultPlaceholder =
            prop("defaultPlaceholderValue") ??
            createDefaultPlaceholder(granularity);
        return {
            value: bindable<readonly (DateValue | undefined)[]>(() => ({
                defaultValue: prop("defaultValue") ?? [],
                value: prop("value"),
            })),
            placeholderValue: bindable<DateValue>(() => ({
                defaultValue: defaultPlaceholder,
                value: prop("placeholderValue"),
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
        "PLACEHOLDER.SET": {
            actions: ["setPlaceholderValue"],
        },
    },

    states: {
        idle: {
            on: {
                FOCUS: {
                    target: "focused",
                    actions: ["focusFirstSegment", "notifyFocusEnter"],
                },
                "SEGMENT.FOCUS": {
                    target: "focused",
                    actions: ["focusSegment", "notifyFocusEnter"],
                },
                "SEGMENT.TYPE_DIGIT": {
                    guard: "isInteractive",
                    actions: ["typeDigit"],
                },
                "SEGMENT.SET_DAY_PERIOD": {
                    guard: "isInteractive",
                    actions: ["setDayPeriod"],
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
                FOCUS: {
                    actions: ["focusFirstSegment"],
                },
                "SEGMENT.FOCUS": {
                    actions: ["focusSegment"],
                },
                "SEGMENT.BLUR": {
                    target: "idle",
                    actions: ["blurSegment", "notifyFocusExit"],
                },
                "SEGMENT.TYPE_DIGIT": {
                    guard: "isInteractive",
                    actions: ["typeDigit"],
                },
                "SEGMENT.SET_DAY_PERIOD": {
                    guard: "isInteractive",
                    actions: ["setDayPeriod"],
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

            setPlaceholderValue({ context, prop, event }) {
                if (event.type !== "PLACEHOLDER.SET") return;
                context.set("placeholderValue", event.value);
                prop("onPlaceholderChange")?.({
                    placeholderValue: event.value,
                });
            },

            focusFirstSegment({ context, prop, event }) {
                const index = event.type === "FOCUS" ? (event.index ?? 0) : 0;
                const locale = prop("locale") ?? "en-US";
                const segments = computeSegments(
                    locale,
                    context.get("value")[index],
                    context.get("partials")[index],
                    undefined,
                    {
                        granularity: prop("granularity") ?? "day",
                        hourCycle: prop("hourCycle"),
                        hideTimeZone: prop("hideTimeZone"),
                        shouldForceLeadingZeros: prop(
                            "shouldForceLeadingZeros",
                        ),
                        timeZone: prop("timeZone"),
                        placeholderValue: context.get("placeholderValue"),
                        translations: prop("translations"),
                    },
                );
                const firstEditable = segments.find((s) => s.isEditable);
                if (firstEditable) {
                    context.set(
                        "activeSegment",
                        `${index}:${firstEditable.type}`,
                    );
                    context.set("digitBuffer", "");
                }
            },

            focusSegment({ context, event }) {
                if (event.type !== "SEGMENT.FOCUS") return;
                const key = `${event.index}:${event.segmentType}`;
                if (context.get("activeSegment") !== key) {
                    context.set("activeSegment", key);
                    context.set("digitBuffer", "");
                }
            },

            notifyFocusEnter({ context, prop }) {
                prop("onFocusChange")?.({
                    focused: true,
                    activeSegment: context.get("activeSegment"),
                });
            },

            blurSegment({ context }) {
                context.set("activeSegment", null);
                context.set("digitBuffer", "");
            },

            notifyFocusExit({ prop }) {
                prop("onFocusChange")?.({
                    focused: false,
                    activeSegment: null,
                });
            },

            setDayPeriod({ context, refs, prop, event }) {
                if (event.type !== "SEGMENT.SET_DAY_PERIOD") return;
                refs.set("lastClearedKey", null);
                context.set("digitBuffer", "");
                const granularity = prop("granularity") ?? "day";
                const placeholder = context.get("placeholderValue");
                const values = [...context.get("value")];
                const partials = [...context.get("partials")];
                const existing = values[event.index];
                const currentFields = resolveCurrentFields(
                    existing,
                    partials[event.index],
                    granularity,
                );

                let nextHour = currentFields.hour;
                if (nextHour !== undefined) {
                    const isPm = nextHour >= 12;
                    if (event.dayPeriod === "PM" && !isPm) {
                        nextHour += 12;
                    } else if (event.dayPeriod === "AM" && isPm) {
                        nextHour -= 12;
                    }
                }
                const nextFields: PartialDateFields = {
                    ...currentFields,
                    hour: nextHour,
                    dayPeriod: event.dayPeriod,
                };

                const locale = prop("locale") ?? "en-US";
                const hourCycle = resolveHourCycle(locale, prop("hourCycle"));
                const built = buildDate(
                    nextFields,
                    granularity,
                    existing,
                    placeholder,
                    hourCycle,
                );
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

            typeDigit({ context, refs, prop, event }) {
                if (event.type !== "SEGMENT.TYPE_DIGIT") return;
                if (event.segmentType === "dayPeriod") return;
                refs.set("lastClearedKey", null);
                const locale = prop("locale") ?? "en-US";
                const granularity = prop("granularity") ?? "day";
                const hourCycle = resolveHourCycle(locale, prop("hourCycle"));
                const placeholder = context.get("placeholderValue");
                const key = `${event.index}:${event.segmentType}`;
                const prevKey = context.get("activeSegment");
                const prevBuf =
                    prevKey === key ? context.get("digitBuffer") : "";
                const values = [...context.get("value")];
                const partials = [...context.get("partials")];
                const existing = values[event.index];
                const currentFields = resolveCurrentFields(
                    existing,
                    partials[event.index],
                    granularity,
                );

                const { min, max, maxDigits } = segmentBounds(
                    event.segmentType,
                    currentFields,
                    hourCycle,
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
                    min > 0 && nextBuf.length < maxDigits && parsed === 0
                        ? undefined
                        : Math.min(max, Math.max(min, parsed));

                let nextFields: PartialDateFields;
                if (event.segmentType === "hour" && hourCycle === 12) {
                    const period =
                        currentFields.dayPeriod ??
                        (currentFields.hour !== undefined
                            ? currentFields.hour >= 12
                                ? "PM"
                                : "AM"
                            : hasTime(placeholder) && placeholder.hour >= 12
                              ? "PM"
                              : "AM");
                    nextFields = normalizePartialFields({
                        ...currentFields,
                        hour:
                            effectiveValue !== undefined
                                ? to24Hour(effectiveValue, period)
                                : currentFields.hour,
                        dayPeriod: period,
                    });
                } else {
                    const nextVal =
                        effectiveValue ?? currentFields[event.segmentType];
                    nextFields = normalizePartialFields({
                        ...currentFields,
                        [event.segmentType]: nextVal,
                        ...(event.segmentType === "hour" &&
                        nextVal !== undefined
                            ? { dayPeriod: nextVal >= 12 ? "PM" : "AM" }
                            : {}),
                    });
                }
                partials[event.index] = nextFields;
                context.set("partials", partials);

                const built = buildDate(
                    nextFields,
                    granularity,
                    existing,
                    placeholder,
                    hourCycle,
                );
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
                const locale = prop("locale") ?? "en-US";
                const granularity = prop("granularity") ?? "day";
                const hourCycle = resolveHourCycle(locale, prop("hourCycle"));
                const placeholder = context.get("placeholderValue");
                const values = [...context.get("value")];
                const partials = [...context.get("partials")];
                const existing = values[event.index];
                const currentFields = resolveCurrentFields(
                    existing,
                    partials[event.index],
                    granularity,
                );

                let nextFields: PartialDateFields;

                if (event.segmentType === "dayPeriod") {
                    const curPeriod =
                        currentFields.dayPeriod ??
                        (currentFields.hour !== undefined
                            ? currentFields.hour >= 12
                                ? "PM"
                                : "AM"
                            : undefined);
                    const nextPeriod: "AM" | "PM" =
                        curPeriod === undefined
                            ? hasTime(placeholder) && placeholder.hour >= 12
                                ? "PM"
                                : "AM"
                            : curPeriod === "AM"
                              ? "PM"
                              : "AM";
                    let nextHour = currentFields.hour;
                    if (nextHour !== undefined) {
                        if (nextPeriod === "PM" && nextHour < 12) {
                            nextHour += 12;
                        } else if (nextPeriod === "AM" && nextHour >= 12) {
                            nextHour -= 12;
                        }
                    }
                    nextFields = {
                        ...currentFields,
                        hour: nextHour,
                        dayPeriod: nextPeriod,
                    };
                } else {
                    const { min, max } = segmentBounds(
                        event.segmentType,
                        currentFields,
                        hourCycle,
                    );
                    const fallback =
                        event.segmentType === "year"
                            ? placeholder.year
                            : event.segmentType === "month"
                              ? placeholder.month
                              : event.segmentType === "day"
                                ? placeholder.day
                                : event.segmentType === "hour"
                                  ? hasTime(placeholder)
                                      ? hourCycle === 12
                                          ? placeholder.hour % 12 === 0
                                              ? 12
                                              : placeholder.hour % 12
                                          : placeholder.hour
                                      : min
                                  : event.segmentType === "minute"
                                    ? hasTime(placeholder)
                                        ? placeholder.minute
                                        : 0
                                    : hasTime(placeholder)
                                      ? placeholder.second
                                      : 0;

                    if (event.segmentType === "hour" && hourCycle === 12) {
                        const rawHour = currentFields.hour;
                        const period =
                            currentFields.dayPeriod ??
                            (rawHour !== undefined
                                ? rawHour >= 12
                                    ? "PM"
                                    : "AM"
                                : hasTime(placeholder) && placeholder.hour >= 12
                                  ? "PM"
                                  : "AM");
                        const curDisplay =
                            rawHour === undefined
                                ? undefined
                                : rawHour % 12 === 0
                                  ? 12
                                  : rawHour % 12;
                        let nextDisplay: number;
                        if (curDisplay === undefined) {
                            nextDisplay = Math.min(
                                max,
                                Math.max(min, fallback),
                            );
                        } else {
                            nextDisplay = curDisplay + event.delta;
                            if (nextDisplay > max) nextDisplay = min;
                            if (nextDisplay < min) nextDisplay = max;
                        }
                        nextFields = normalizePartialFields({
                            ...currentFields,
                            hour: to24Hour(nextDisplay, period),
                            dayPeriod: period,
                        });
                    } else {
                        const cur = currentFields[event.segmentType];
                        let nextVal: number;
                        if (cur === undefined) {
                            nextVal = Math.min(max, Math.max(min, fallback));
                        } else {
                            nextVal = cur + event.delta;
                            if (nextVal > max) nextVal = min;
                            if (nextVal < min) nextVal = max;
                        }
                        nextFields = normalizePartialFields({
                            ...currentFields,
                            [event.segmentType]: nextVal,
                            ...(event.segmentType === "hour"
                                ? { dayPeriod: nextVal >= 12 ? "PM" : "AM" }
                                : {}),
                        });
                    }
                }

                const built = buildDate(
                    nextFields,
                    granularity,
                    existing,
                    placeholder,
                    hourCycle,
                );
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
                const locale = prop("locale") ?? "en-US";
                const granularity = prop("granularity") ?? "day";
                const hourCycle = resolveHourCycle(locale, prop("hourCycle"));
                const placeholder = context.get("placeholderValue");
                const values = [...context.get("value")];
                const partials = [...context.get("partials")];
                const existing = values[event.index];
                const currentFields = resolveCurrentFields(
                    existing,
                    partials[event.index],
                    granularity,
                );

                let nextFields: PartialDateFields;
                if (event.segmentType === "dayPeriod") {
                    const nextPeriod: "AM" | "PM" =
                        event.bound === "min" ? "AM" : "PM";
                    let nextHour = currentFields.hour;
                    if (nextHour !== undefined) {
                        if (nextPeriod === "PM" && nextHour < 12) {
                            nextHour += 12;
                        } else if (nextPeriod === "AM" && nextHour >= 12) {
                            nextHour -= 12;
                        }
                    }
                    nextFields = {
                        ...currentFields,
                        hour: nextHour,
                        dayPeriod: nextPeriod,
                    };
                } else if (event.segmentType === "hour" && hourCycle === 12) {
                    const period =
                        currentFields.dayPeriod ??
                        (currentFields.hour !== undefined
                            ? currentFields.hour >= 12
                                ? "PM"
                                : "AM"
                            : "AM");
                    const displayBound = event.bound === "min" ? 1 : 12;
                    nextFields = normalizePartialFields({
                        ...currentFields,
                        hour: to24Hour(displayBound, period),
                        dayPeriod: period,
                    });
                } else {
                    const { min, max } = segmentBounds(
                        event.segmentType,
                        currentFields,
                        hourCycle,
                    );
                    const boundVal = event.bound === "min" ? min : max;
                    nextFields = normalizePartialFields({
                        ...currentFields,
                        [event.segmentType]: boundVal,
                        ...(event.segmentType === "hour"
                            ? { dayPeriod: boundVal >= 12 ? "PM" : "AM" }
                            : {}),
                    });
                }

                const built = buildDate(
                    nextFields,
                    granularity,
                    existing,
                    placeholder,
                    hourCycle,
                );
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
                const granularity = prop("granularity") ?? "day";
                const values = [...context.get("value")];
                const partials = [...context.get("partials")];
                const currentFields = resolveCurrentFields(
                    values[event.index],
                    partials[event.index],
                    granularity,
                );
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
