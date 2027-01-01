import {
    CalendarDate,
    CalendarDateTime,
    endOfMonth,
    getLocalTimeZone,
    isSameDay,
    isWeekend,
    parseDate,
    startOfMonth,
    today,
} from "@internationalized/date";
import { createMachine } from "@pureform/fsm-core";

import type {
    DatePickerProps,
    DatePickerSchema,
    DateRangePreset,
    DateValue,
    DateView,
    InputValueChangeDetails,
    InvalidInputReason,
    LocaleDetails,
    VisibleRangeText,
} from "./date-picker.types";

const VIEW_ORDER: readonly DateView[] = ["day", "month", "year"];

export const clampView = (
    view: DateView,
    minView: DateView = "day",
    maxView: DateView = "year",
): DateView => {
    const minIdx = VIEW_ORDER.indexOf(minView);
    const maxIdx = Math.max(minIdx, VIEW_ORDER.indexOf(maxView));
    const idx = VIEW_ORDER.indexOf(view);
    const clamped = Math.min(maxIdx, Math.max(minIdx, idx));
    return VIEW_ORDER[clamped]!;
};

export const isViewAllowed = (
    view: DateView,
    minView: DateView = "day",
    maxView: DateView = "year",
): boolean => {
    const minIdx = VIEW_ORDER.indexOf(minView);
    const maxIdx = Math.max(minIdx, VIEW_ORDER.indexOf(maxView));
    const idx = VIEW_ORDER.indexOf(view);
    return idx >= minIdx && idx <= maxIdx;
};

export const parse = (value: string): CalendarDate => parseDate(value);

export const toISO = (value: DateValue): string =>
    `${String(value.year).padStart(4, "0")}-${String(value.month).padStart(2, "0")}-${String(value.day).padStart(2, "0")}`;

export function formatDateForLocale(
    date: DateValue,
    locale: string,
    opts?: Intl.DateTimeFormatOptions,
): string {
    const jsDate = new Date(Date.UTC(date.year, date.month - 1, date.day));
    return new Intl.DateTimeFormat(locale, {
        calendar: "gregory",
        timeZone: "UTC",
        ...(opts ?? {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
        }),
    }).format(jsDate);
}

export function formatVisibleRangeText(
    start: DateValue,
    end: DateValue,
    view: DateView,
    locale: string,
): VisibleRangeText {
    if (view === "year") {
        const decadeStart = Math.floor(start.year / 12) * 12;
        const decadeEnd = decadeStart + 11;
        return {
            start: String(decadeStart),
            end: String(decadeEnd),
            formatted: `${decadeStart} - ${decadeEnd}`,
        };
    }
    if (view === "month") {
        const yr = String(start.year);
        return { start: yr, end: yr, formatted: yr };
    }
    const startText = formatDateForLocale(start, locale, {
        month: "long",
        year: "numeric",
    });
    const endText = formatDateForLocale(end, locale, {
        month: "long",
        year: "numeric",
    });
    const sameMonth = start.year === end.year && start.month === end.month;
    return {
        start: startText,
        end: endText,
        formatted: sameMonth ? startText : `${startText} - ${endText}`,
    };
}

export function getISOWeekNumber(date: DateValue): number {
    const utc = new Date(Date.UTC(date.year, date.month - 1, date.day));
    const dayNum = utc.getUTCDay() || 7;
    utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
    return Math.ceil(
        ((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7,
    );
}

export function computeRangePresetValue(
    preset: DateRangePreset,
    timeZone?: string,
    startOfWeek = 0,
): readonly CalendarDate[] {
    const now = getToday(timeZone);
    switch (preset) {
        case "last3Days":
            return [now.subtract({ days: 2 }), now];
        case "last7Days":
            return [now.subtract({ days: 6 }), now];
        case "last14Days":
            return [now.subtract({ days: 13 }), now];
        case "last30Days":
            return [now.subtract({ days: 29 }), now];
        case "last90Days":
            return [now.subtract({ days: 89 }), now];
        case "thisWeek": {
            const dow = new Date(
                Date.UTC(now.year, now.month - 1, now.day),
            ).getUTCDay();
            const diff = (dow - startOfWeek + 7) % 7;
            const start = now.subtract({ days: diff });
            return [start, start.add({ days: 6 })];
        }
        case "lastWeek": {
            const dow = new Date(
                Date.UTC(now.year, now.month - 1, now.day),
            ).getUTCDay();
            const diff = (dow - startOfWeek + 7) % 7;
            const thisStart = now.subtract({ days: diff });
            return [
                thisStart.subtract({ days: 7 }),
                thisStart.subtract({ days: 1 }),
            ];
        }
        case "thisMonth":
            return [startOfMonth(now), endOfMonth(now)];
        case "lastMonth": {
            const prev = now.subtract({ months: 1 });
            return [startOfMonth(prev), endOfMonth(prev)];
        }
        case "thisQuarter": {
            const qMonth = Math.floor((now.month - 1) / 3) * 3 + 1;
            const qStart = new CalendarDate(now.year, qMonth, 1);
            const qEnd = endOfMonth(new CalendarDate(now.year, qMonth + 2, 1));
            return [qStart, qEnd];
        }
        case "lastQuarter": {
            const qMonth = Math.floor((now.month - 1) / 3) * 3 + 1;
            const thisQStart = new CalendarDate(now.year, qMonth, 1);
            const prevQStart = thisQStart.subtract({ months: 3 });
            const prevQEnd = endOfMonth(prevQStart.add({ months: 2 }));
            return [prevQStart, prevQEnd];
        }
        case "thisYear":
            return [
                new CalendarDate(now.year, 1, 1),
                new CalendarDate(now.year, 12, 31),
            ];
        case "lastYear":
            return [
                new CalendarDate(now.year - 1, 1, 1),
                new CalendarDate(now.year - 1, 12, 31),
            ];
    }
}

const normalizeLocaleDigits = (text: string, locale: string): string => {
    const formatter = new Intl.NumberFormat(locale, { useGrouping: false });
    const map = new Map<string, string>();
    for (let d = 0; d <= 9; d++) {
        const localized = formatter.format(d);
        if (localized !== String(d)) {
            map.set(localized, String(d));
        }
    }
    if (map.size === 0) return text;
    let out = "";
    for (const ch of text) {
        out += map.get(ch) ?? ch;
    }
    return out;
};

export function parseLocaleDateInput(
    text: string,
    locale: string,
): CalendarDate | null {
    const trimmed = normalizeLocaleDigits(text.trim(), locale);
    if (!trimmed) return null;

    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        try {
            return parseDate(trimmed);
        } catch {
            return null;
        }
    }

    const nums = trimmed.match(/\d+/g);
    if (!nums || nums.length !== 3) return null;
    const parts = new Intl.DateTimeFormat(locale, {
        calendar: "gregory",
        timeZone: "UTC",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    })
        .formatToParts(new Date(Date.UTC(2026, 7, 17)))
        .filter(
            (p) => p.type === "month" || p.type === "day" || p.type === "year",
        )
        .map((p) => p.type);

    let year = 0;
    let month = 0;
    let day = 0;
    for (let i = 0; i < 3; i++) {
        const val = Number.parseInt(nums[i]!, 10);
        if (parts[i] === "year") year = val;
        else if (parts[i] === "month") month = val;
        else if (parts[i] === "day") day = val;
    }
    if (year < 100 || month < 1 || month > 12 || day < 1 || day > 31) {
        return null;
    }
    const maxDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    if (day > maxDay) return null;
    try {
        return new CalendarDate(year, month, day);
    } catch {
        return null;
    }
}

export function isDateOutOfBounds(
    date: DateValue,
    min?: DateValue,
    max?: DateValue,
): boolean {
    if (min) {
        const cmp =
            "hour" in min
                ? date.compare(min)
                : new CalendarDate(
                      date.calendar,
                      date.era,
                      date.year,
                      date.month,
                      date.day,
                  ).compare(min);
        if (cmp < 0) return true;
    }
    if (max) {
        const cmp =
            "hour" in max
                ? date.compare(max)
                : new CalendarDate(
                      date.calendar,
                      date.era,
                      date.year,
                      date.month,
                      date.day,
                  ).compare(max);
        if (cmp > 0) return true;
    }
    return false;
}

export function getMonthWeeks(
    focused: DateValue,
    startOfWeek: number,
    fixedWeeks = false,
): readonly (readonly CalendarDate[])[] {
    const first = startOfMonth(
        new CalendarDate(focused.year, focused.month, 1),
    );
    const jsDow = new Date(
        Date.UTC(first.year, first.month - 1, first.day),
    ).getUTCDay();
    const diff = (jsDow - startOfWeek + 7) % 7;
    const daysInMonth = endOfMonth(first).day;
    const count = fixedWeeks ? 6 : Math.ceil((diff + daysInMonth) / 7);
    let cursor = first.subtract({ days: diff });
    const weeks: CalendarDate[][] = [];
    for (let w = 0; w < count; w++) {
        const row: CalendarDate[] = [];
        for (let d = 0; d < 7; d++) {
            row.push(cursor);
            cursor = cursor.add({ days: 1 });
        }
        weeks.push(row);
    }
    return weeks;
}

export function getToday(timeZone?: string): CalendarDate {
    return today(timeZone ?? getLocalTimeZone());
}

export { isSameDay, isWeekend };

export const formatDateWithProp = (
    date: DateValue,
    locale: string,
    timeZone: string,
    customFormat?: DatePickerProps["format"],
): string =>
    customFormat
        ? customFormat(date, { locale, timeZone })
        : formatDateForLocale(date, locale);

const parseInputWithProp = (
    raw: string,
    locale: string,
    timeZone: string,
    customParse?: DatePickerProps["parse"],
): DateValue | null => {
    if (customParse) {
        const details: LocaleDetails = { locale, timeZone };
        return customParse(raw, details) ?? null;
    }
    return parseLocaleDateInput(raw, locale);
};

const syncInputValuesFromDates = (
    context: {
        get(key: "inputValue"): string;
        get(key: "inputValues"): readonly string[];
        set(key: "inputValue", value: string): void;
        set(key: "inputValues", value: readonly string[]): void;
    },
    onInputValueChange:
        | ((details: InputValueChangeDetails) => void)
        | undefined,
    dates: readonly DateValue[],
    locale: string,
    timeZone: string,
    customFormat?: DatePickerProps["format"],
) => {
    const formatted = dates.map((d) =>
        formatDateWithProp(d, locale, timeZone, customFormat),
    );
    const next0 = formatted[0] ?? "";
    context.set("inputValues", formatted);
    if (context.get("inputValue") !== next0) {
        context.set("inputValue", next0);
        onInputValueChange?.({ inputValue: next0 });
    }
};

const syncSingleInputValue = (
    context: {
        get(key: "inputValue"): string;
        get(key: "inputValues"): readonly string[];
        set(key: "inputValue", value: string): void;
        set(key: "inputValues", value: readonly string[]): void;
    },
    onInputValueChange:
        | ((details: InputValueChangeDetails) => void)
        | undefined,
    next: string,
    index = 0,
) => {
    const prevList = [...context.get("inputValues")];
    const prevAtIndex =
        index === 0 ? context.get("inputValue") : (prevList[index] ?? "");
    prevList[index] = next;
    context.set("inputValues", prevList);
    if (index === 0) {
        context.set("inputValue", next);
    }
    if (prevAtIndex === next) return;
    onInputValueChange?.(
        index === 0 ? { inputValue: next } : { inputValue: next, index },
    );
};

const monthStartOf = (date: DateValue): DateValue =>
    startOfMonth(new CalendarDate(date.year, date.month, 1));

export const alignStartValue = (
    currentStart: DateValue,
    target: DateValue,
    numOfMonths: number,
): DateValue => {
    const months = Math.max(1, numOfMonths);
    const start = monthStartOf(currentStart);
    const end = endOfMonth(start.add({ months: months - 1 }));
    if (target.compare(start) >= 0 && target.compare(end) <= 0) {
        return start;
    }
    const targetMonth = monthStartOf(target);
    return target.compare(start) < 0
        ? targetMonth
        : targetMonth.subtract({ months: months - 1 });
};

export const machine = createMachine<DatePickerSchema>({
    props({ props }) {
        return {
            id: "",
            dir: "ltr",
            locale: "en-US",
            startOfWeek: 0,
            numOfMonths: 1,
            showWeekNumbers: false,
            selectionMode: "single",
            outsideDaySelectable: false,
            minView: "day",
            maxView: "year",
            fixOnBlur: true,
            inline: false,
            closeOnSelect: true,
            preserveInvalidInput: false,
            defaultView: "day",
            defaultValue: [],
            defaultOpen: false,
            ...props,
        };
    },

    refs({ prop }) {
        return {
            initialValue: prop("defaultValue") ?? [],
            restoreFocusOnClose: true,
            preservedInvalidInput: false,
        };
    },

    context({ bindable, prop }) {
        const initialValues = prop("value") ?? prop("defaultValue") ?? [];
        const locale = prop("locale") ?? "en-US";
        const timeZone = prop("timeZone") ?? getLocalTimeZone();
        const customFormat = prop("format");
        const minView = prop("minView") ?? "day";
        const maxView = prop("maxView") ?? "year";
        const defaultFocused =
            prop("defaultFocusedValue") ??
            initialValues[0] ??
            getToday(prop("timeZone"));
        const initialFormatted = initialValues.map((d) =>
            formatDateWithProp(d, locale, timeZone, customFormat),
        );
        return {
            open: bindable<boolean>(() => ({
                defaultValue: Boolean(prop("inline") || prop("defaultOpen")),
                value: prop("inline") ? true : prop("open"),
            })),
            view: bindable<DateView>(() => ({
                defaultValue: clampView(
                    prop("defaultView") ?? "day",
                    minView,
                    maxView,
                ),
                value: prop("view"),
            })),
            value: bindable<readonly DateValue[]>(() => ({
                defaultValue: prop("defaultValue") ?? [],
                value: prop("value"),
            })),
            focusedValue: bindable<DateValue>(() => ({
                defaultValue: defaultFocused,
                value: prop("focusedValue"),
            })),
            startValue: bindable<DateValue>(() => ({
                defaultValue: monthStartOf(defaultFocused),
            })),
            hoveredValue: bindable<DateValue | null>(() => ({
                defaultValue: null,
            })),
            inputValue: bindable<string>(() => ({
                defaultValue: initialFormatted[0] ?? "",
            })),
            inputValues: bindable<readonly string[]>(() => ({
                defaultValue: initialFormatted,
            })),
            fieldsetDisabled: bindable<boolean>(() => ({
                defaultValue: false,
            })),
        };
    },

    initialState({ prop }) {
        return prop("inline") || prop("open") || prop("defaultOpen")
            ? "open"
            : "closed";
    },

    watch({ track, context, prop }) {
        track(
            () => [
                prop("numOfMonths") ?? 1,
                context.get("focusedValue").toString(),
            ],
            () => {
                const current = context.get("startValue");
                const aligned = alignStartValue(
                    current,
                    context.get("focusedValue"),
                    prop("numOfMonths") ?? 1,
                );
                if (aligned.compare(current) !== 0) {
                    context.set("startValue", aligned);
                }
            },
        );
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
        "VIEW.SET": {
            actions: ["setView"],
        },
        "FOCUS.SET": {
            actions: ["setFocusedValue"],
        },
        "HOVER.SET": {
            actions: ["setHoveredValue"],
        },
        "VIEW.PREV": {
            actions: ["navigatePrev"],
        },
        "VIEW.NEXT": {
            actions: ["navigateNext"],
        },
        "DAY.SELECT": {
            guard: "isInteractive",
            actions: ["selectDay"],
        },
        "TODAY.SELECT": {
            guard: "isInteractive",
            actions: ["selectToday"],
        },
        "TIME.SET": {
            guard: "isInteractive",
            actions: ["setTime"],
        },
        "MONTH.SELECT": {
            guard: "isInteractive",
            actions: ["selectMonth"],
        },
        "YEAR.SELECT": {
            guard: "isInteractive",
            actions: ["selectYear"],
        },
        "INPUT.CHANGE": {
            guard: "isInteractive",
            actions: ["changeInput"],
        },
        "INPUT.SYNC": {
            actions: ["syncInput"],
        },
        "INPUT.COMMIT": {
            guard: "isInteractive",
            actions: ["commitInput"],
        },
        OPEN: {
            guard: "canOpen",
            target: "open",
            actions: ["openPicker"],
        },
        CLOSE: {
            guard: "canClose",
            target: "closed",
            actions: ["closePicker"],
        },
        TOGGLE: [
            {
                guard: "isOpenAndCanClose",
                target: "closed",
                actions: ["closePicker"],
            },
            {
                guard: "canOpen",
                target: "open",
                actions: ["openPicker"],
            },
        ],
    },

    states: {
        closed: {},
        open: {},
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
            canOpen({ prop, context }) {
                return (
                    !prop("disabled") &&
                    !context.get("fieldsetDisabled") &&
                    !prop("readOnly") &&
                    !context.get("open")
                );
            },
            canClose({ prop, context }) {
                return !prop("inline") && context.get("open");
            },
            isOpenAndCanClose({ prop, context }) {
                return !prop("inline") && context.get("open");
            },
        },

        actions: {
            setFieldsetDisabled({ context, event }) {
                if (event.type !== "FIELDSET.DISABLED_CHANGE") return;
                context.set("fieldsetDisabled", event.disabled);
            },

            resetValue({ context, refs, prop }) {
                const initial = refs.get("initialValue");
                const locale = prop("locale") ?? "en-US";
                const timeZone = prop("timeZone") ?? getLocalTimeZone();
                const customFormat = prop("format");
                context.set("value", initial);
                syncInputValuesFromDates(
                    context,
                    prop("onInputValueChange"),
                    initial,
                    locale,
                    timeZone,
                    customFormat,
                );
                prop("onValueChange")?.({
                    value: initial,
                    valueAsString: initial.map((d) =>
                        formatDateWithProp(d, locale, timeZone, customFormat),
                    ),
                    view: context.get("view"),
                });
            },

            openPicker({ context, prop }) {
                context.set("open", true);
                const first = context.get("value")[0];
                if (first) {
                    context.set("focusedValue", first);
                    context.set(
                        "startValue",
                        alignStartValue(
                            context.get("startValue"),
                            first,
                            prop("numOfMonths") ?? 1,
                        ),
                    );
                }
                prop("onOpenChange")?.({ open: true });
            },

            closePicker({ context, refs, prop, event }) {
                const restore =
                    event.type === "CLOSE" && event.restoreFocus !== undefined
                        ? event.restoreFocus
                        : true;
                refs.set("restoreFocusOnClose", restore);
                context.set("hoveredValue", null);
                context.set("open", false);
                prop("onOpenChange")?.({ open: false });
            },

            setView({ context, prop, event }) {
                if (event.type !== "VIEW.SET") return;
                const minView = prop("minView") ?? "day";
                const maxView = prop("maxView") ?? "year";
                if (!isViewAllowed(event.view, minView, maxView)) return;
                if (context.get("view") === event.view) return;
                context.set("view", event.view);
                prop("onViewChange")?.({ view: event.view });
            },

            setFocusedValue({ context, prop, event }) {
                if (event.type !== "FOCUS.SET") return;
                context.set("focusedValue", event.value);
                context.set(
                    "startValue",
                    alignStartValue(
                        context.get("startValue"),
                        event.value,
                        prop("numOfMonths") ?? 1,
                    ),
                );
                prop("onFocusChange")?.({
                    focusedValue: event.value,
                    view: context.get("view"),
                    value: context.get("value"),
                });
            },

            setHoveredValue({ context, event }) {
                if (event.type !== "HOVER.SET") return;
                context.set("hoveredValue", event.value);
            },

            navigatePrev({ context, prop, event }) {
                const view =
                    (event.type === "VIEW.PREV" ? event.view : undefined) ??
                    context.get("view");
                const focused = context.get("focusedValue");
                const next =
                    view === "year"
                        ? focused.subtract({ years: 12 })
                        : view === "month"
                          ? focused.subtract({ years: 1 })
                          : focused.subtract({ months: 1 });
                context.set("focusedValue", next);
                context.set(
                    "startValue",
                    view === "day"
                        ? monthStartOf(
                              context.get("startValue").subtract({ months: 1 }),
                          )
                        : monthStartOf(next),
                );
                prop("onFocusChange")?.({
                    focusedValue: next,
                    view: context.get("view"),
                    value: context.get("value"),
                });
            },

            navigateNext({ context, prop, event }) {
                const view =
                    (event.type === "VIEW.NEXT" ? event.view : undefined) ??
                    context.get("view");
                const focused = context.get("focusedValue");
                const next =
                    view === "year"
                        ? focused.add({ years: 12 })
                        : view === "month"
                          ? focused.add({ years: 1 })
                          : focused.add({ months: 1 });
                context.set("focusedValue", next);
                context.set(
                    "startValue",
                    view === "day"
                        ? monthStartOf(
                              context.get("startValue").add({ months: 1 }),
                          )
                        : monthStartOf(next),
                );
                prop("onFocusChange")?.({
                    focusedValue: next,
                    view: context.get("view"),
                    value: context.get("value"),
                });
            },

            setValue({ context, prop, event }) {
                if (event.type !== "VALUE.SET") return;
                const locale = prop("locale") ?? "en-US";
                const timeZone = prop("timeZone") ?? getLocalTimeZone();
                const customFormat = prop("format");
                context.set("value", event.value);
                context.set("hoveredValue", null);
                syncInputValuesFromDates(
                    context,
                    prop("onInputValueChange"),
                    event.value,
                    locale,
                    timeZone,
                    customFormat,
                );
                prop("onValueChange")?.({
                    value: event.value,
                    valueAsString: event.value.map((d) =>
                        formatDateWithProp(d, locale, timeZone, customFormat),
                    ),
                    view: context.get("view"),
                });
            },

            selectDay({ context, prop, event, send }) {
                if (event.type !== "DAY.SELECT") return;
                const date = event.value;
                if (isDateOutOfBounds(date, prop("min"), prop("max"))) return;
                if (prop("isDateUnavailable")?.(date)) return;

                const mode = prop("selectionMode") ?? "single";
                const locale = prop("locale") ?? "en-US";
                const timeZone = prop("timeZone") ?? getLocalTimeZone();
                const customFormat = prop("format");
                const maxSelectedDates = prop("maxSelectedDates");
                const prev = context.get("value");
                let next: DateValue[];
                let shouldClose = false;

                if (mode === "range") {
                    if (prev.length === 1) {
                        const [start] = prev;
                        next =
                            date.compare(start!) < 0
                                ? [date, start!]
                                : [start!, date];
                        shouldClose = true;
                    } else {
                        next = [date];
                    }
                } else if (mode === "multiple") {
                    const exists = prev.some((d) => isSameDay(d, date));
                    if (exists) {
                        next = prev.filter((d) => !isSameDay(d, date));
                    } else {
                        if (
                            maxSelectedDates !== undefined &&
                            prev.length >= maxSelectedDates
                        ) {
                            return;
                        }
                        next = [...prev, date];
                    }
                } else {
                    next = [date];
                    shouldClose = true;
                }

                context.set("value", next);
                context.set("focusedValue", date);
                context.set(
                    "startValue",
                    alignStartValue(
                        context.get("startValue"),
                        date,
                        prop("numOfMonths") ?? 1,
                    ),
                );
                if (shouldClose) {
                    context.set("hoveredValue", null);
                }
                syncInputValuesFromDates(
                    context,
                    prop("onInputValueChange"),
                    next,
                    locale,
                    timeZone,
                    customFormat,
                );
                prop("onValueChange")?.({
                    value: next,
                    valueAsString: next.map((d) =>
                        formatDateWithProp(d, locale, timeZone, customFormat),
                    ),
                    view: context.get("view"),
                });

                if (shouldClose && !prop("inline") && prop("closeOnSelect")) {
                    send({ type: "CLOSE", restoreFocus: true });
                }
            },

            selectToday({ prop, send }) {
                const todayDate = getToday(prop("timeZone"));
                send({ type: "DAY.SELECT", value: todayDate });
            },

            setTime({ context, prop, event }) {
                if (event.type !== "TIME.SET") return;
                const index = event.index ?? 0;
                if (!Number.isInteger(index) || index < 0) return;
                const mode = prop("selectionMode") ?? "single";
                if (mode === "single" && index > 0) return;
                if (mode === "range" && index > 1) return;
                const locale = prop("locale") ?? "en-US";
                const timeZone = prop("timeZone") ?? getLocalTimeZone();
                const customFormat = prop("format");
                const prev = [...context.get("value")];
                if (index > prev.length) return;
                if (index === prev.length && mode === "multiple") {
                    const maxSelectedDates = prop("maxSelectedDates");
                    if (
                        maxSelectedDates !== undefined &&
                        prev.length >= maxSelectedDates
                    ) {
                        return;
                    }
                }
                const base = prev[index] ?? context.get("focusedValue");
                const {
                    hour,
                    minute,
                    second = 0,
                    millisecond = 0,
                } = event.time;
                const updated: DateValue =
                    "timeZone" in base
                        ? base.set({ hour, minute, second, millisecond })
                        : new CalendarDateTime(
                              base.year,
                              base.month,
                              base.day,
                              hour,
                              minute,
                              second,
                              millisecond,
                          );
                if (
                    isDateOutOfBounds(updated, prop("min"), prop("max")) ||
                    prop("isDateUnavailable")?.(updated)
                ) {
                    return;
                }
                prev[index] = updated;
                if (mode === "range" && prev.length === 2) {
                    const [first, second] = prev;
                    if (first && second && first.compare(second) > 0) {
                        prev[0] = second;
                        prev[1] = first;
                    }
                }
                context.set("value", prev);
                context.set("focusedValue", updated);
                context.set(
                    "startValue",
                    alignStartValue(
                        context.get("startValue"),
                        updated,
                        prop("numOfMonths") ?? 1,
                    ),
                );
                syncInputValuesFromDates(
                    context,
                    prop("onInputValueChange"),
                    prev,
                    locale,
                    timeZone,
                    customFormat,
                );
                prop("onValueChange")?.({
                    value: prev,
                    valueAsString: prev.map((d) =>
                        formatDateWithProp(d, locale, timeZone, customFormat),
                    ),
                    view: context.get("view"),
                });
            },

            selectMonth({ context, prop, event, send }) {
                if (event.type !== "MONTH.SELECT") return;
                const focused = context.get("focusedValue");
                const next = focused.set({ month: event.month });
                const minView = prop("minView") ?? "day";
                context.set("focusedValue", next);
                context.set("startValue", monthStartOf(next));
                if (minView === "month") {
                    const locale = prop("locale") ?? "en-US";
                    const timeZone = prop("timeZone") ?? getLocalTimeZone();
                    const customFormat = prop("format");
                    const selected = new CalendarDate(
                        next.year,
                        event.month,
                        1,
                    );
                    if (
                        isDateOutOfBounds(selected, prop("min"), prop("max")) ||
                        prop("isDateUnavailable")?.(selected)
                    ) {
                        return;
                    }
                    const mode = prop("selectionMode") ?? "single";
                    const maxSelectedDates = prop("maxSelectedDates");
                    const prev = context.get("value");
                    let nextValue: DateValue[];
                    let shouldClose = false;

                    if (mode === "range") {
                        if (prev.length === 1) {
                            const [start] = prev;
                            nextValue =
                                selected.compare(start!) < 0
                                    ? [selected, start!]
                                    : [start!, selected];
                            shouldClose = true;
                        } else {
                            nextValue = [selected];
                        }
                    } else if (mode === "multiple") {
                        const exists = prev.some(
                            (d) =>
                                d.year === selected.year &&
                                d.month === selected.month,
                        );
                        if (exists) {
                            nextValue = prev.filter(
                                (d) =>
                                    !(
                                        d.year === selected.year &&
                                        d.month === selected.month
                                    ),
                            );
                        } else {
                            if (
                                maxSelectedDates !== undefined &&
                                prev.length >= maxSelectedDates
                            ) {
                                return;
                            }
                            nextValue = [...prev, selected];
                        }
                    } else {
                        nextValue = [selected];
                        shouldClose = true;
                    }

                    context.set("value", nextValue);
                    if (shouldClose) {
                        context.set("hoveredValue", null);
                    }
                    syncInputValuesFromDates(
                        context,
                        prop("onInputValueChange"),
                        nextValue,
                        locale,
                        timeZone,
                        customFormat,
                    );
                    prop("onValueChange")?.({
                        value: nextValue,
                        valueAsString: nextValue.map((d) =>
                            formatDateWithProp(
                                d,
                                locale,
                                timeZone,
                                customFormat,
                            ),
                        ),
                        view: "month",
                    });
                    prop("onFocusChange")?.({
                        focusedValue: next,
                        view: "month",
                        value: nextValue,
                    });
                    if (
                        shouldClose &&
                        !prop("inline") &&
                        prop("closeOnSelect")
                    ) {
                        send({ type: "CLOSE", restoreFocus: true });
                    }
                    return;
                }
                context.set("view", "day");
                prop("onFocusChange")?.({
                    focusedValue: next,
                    view: "day",
                    value: context.get("value"),
                });
                prop("onViewChange")?.({ view: "day" });
            },

            selectYear({ context, prop, event, send }) {
                if (event.type !== "YEAR.SELECT") return;
                const focused = context.get("focusedValue");
                const next = focused.set({ year: event.year });
                const minView = prop("minView") ?? "day";
                context.set("focusedValue", next);
                context.set("startValue", monthStartOf(next));
                if (minView === "year") {
                    const locale = prop("locale") ?? "en-US";
                    const timeZone = prop("timeZone") ?? getLocalTimeZone();
                    const customFormat = prop("format");
                    const selected = new CalendarDate(event.year, 1, 1);
                    if (
                        isDateOutOfBounds(selected, prop("min"), prop("max")) ||
                        prop("isDateUnavailable")?.(selected)
                    ) {
                        return;
                    }
                    const mode = prop("selectionMode") ?? "single";
                    const maxSelectedDates = prop("maxSelectedDates");
                    const prev = context.get("value");
                    let nextValue: DateValue[];
                    let shouldClose = false;

                    if (mode === "range") {
                        if (prev.length === 1) {
                            const [start] = prev;
                            nextValue =
                                selected.compare(start!) < 0
                                    ? [selected, start!]
                                    : [start!, selected];
                            shouldClose = true;
                        } else {
                            nextValue = [selected];
                        }
                    } else if (mode === "multiple") {
                        const exists = prev.some(
                            (d) => d.year === selected.year,
                        );
                        if (exists) {
                            nextValue = prev.filter(
                                (d) => d.year !== selected.year,
                            );
                        } else {
                            if (
                                maxSelectedDates !== undefined &&
                                prev.length >= maxSelectedDates
                            ) {
                                return;
                            }
                            nextValue = [...prev, selected];
                        }
                    } else {
                        nextValue = [selected];
                        shouldClose = true;
                    }

                    context.set("value", nextValue);
                    if (shouldClose) {
                        context.set("hoveredValue", null);
                    }
                    syncInputValuesFromDates(
                        context,
                        prop("onInputValueChange"),
                        nextValue,
                        locale,
                        timeZone,
                        customFormat,
                    );
                    prop("onValueChange")?.({
                        value: nextValue,
                        valueAsString: nextValue.map((d) =>
                            formatDateWithProp(
                                d,
                                locale,
                                timeZone,
                                customFormat,
                            ),
                        ),
                        view: "year",
                    });
                    prop("onFocusChange")?.({
                        focusedValue: next,
                        view: "year",
                        value: nextValue,
                    });
                    if (
                        shouldClose &&
                        !prop("inline") &&
                        prop("closeOnSelect")
                    ) {
                        send({ type: "CLOSE", restoreFocus: true });
                    }
                    return;
                }
                context.set("view", "month");
                prop("onFocusChange")?.({
                    focusedValue: next,
                    view: "month",
                    value: context.get("value"),
                });
                prop("onViewChange")?.({ view: "month" });
            },

            changeInput({ context, prop, event }) {
                if (event.type !== "INPUT.CHANGE") return;
                syncSingleInputValue(
                    context,
                    prop("onInputValueChange"),
                    event.value,
                    event.index ?? 0,
                );
            },

            syncInput({ context, event }) {
                if (event.type !== "INPUT.SYNC") return;
                const index = event.index ?? 0;
                const nextList = [...context.get("inputValues")];
                nextList[index] = event.value;
                context.set("inputValues", nextList);
                if (index === 0) {
                    context.set("inputValue", event.value);
                }
            },

            commitInput({ context, prop, refs, event }) {
                if (event.type !== "INPUT.COMMIT") return;
                const index = event.index ?? 0;
                const shouldFix =
                    (event.fixOnBlur ?? prop("fixOnBlur") ?? true) &&
                    !prop("preserveInvalidInput");
                refs.set("preservedInvalidInput", false);
                const locale = prop("locale") ?? "en-US";
                const timeZone = prop("timeZone") ?? getLocalTimeZone();
                const customFormat = prop("format");
                const customParse = prop("parse");
                const current =
                    index === 0
                        ? context.get("inputValue")
                        : (context.get("inputValues")[index] ?? "");
                const raw = current.trim();
                if (!raw) {
                    syncSingleInputValue(
                        context,
                        prop("onInputValueChange"),
                        "",
                        index,
                    );
                    const prev = context.get("value");
                    if (prev.length > 0) {
                        const mode = prop("selectionMode") ?? "single";
                        if (mode === "multiple" && index >= prev.length) {
                            return;
                        }
                        const next =
                            mode === "multiple"
                                ? prev.filter((_, i) => i !== index)
                                : mode === "range" && index === 1 && prev[0]
                                  ? [prev[0]]
                                  : [];
                        context.set("value", next);
                        syncInputValuesFromDates(
                            context,
                            prop("onInputValueChange"),
                            next,
                            locale,
                            timeZone,
                            customFormat,
                        );
                        prop("onValueChange")?.({
                            value: next,
                            valueAsString: next.map((d) =>
                                formatDateWithProp(
                                    d,
                                    locale,
                                    timeZone,
                                    customFormat,
                                ),
                            ),
                            view: context.get("view"),
                        });
                    }
                    return;
                }
                const reject = (reason: InvalidInputReason) => {
                    prop("onInvalidInput")?.(
                        index === 0
                            ? { inputValue: current, reason }
                            : { inputValue: current, reason, index },
                    );
                    if (!shouldFix) {
                        refs.set("preservedInvalidInput", true);
                        return;
                    }
                    const committed = context.get("value")[index];
                    syncSingleInputValue(
                        context,
                        prop("onInputValueChange"),
                        committed
                            ? formatDateWithProp(
                                  committed,
                                  locale,
                                  timeZone,
                                  customFormat,
                              )
                            : "",
                        index,
                    );
                };
                const parsed = parseInputWithProp(
                    raw,
                    locale,
                    timeZone,
                    customParse,
                );
                if (!parsed) {
                    reject("format");
                    return;
                }
                if (isDateOutOfBounds(parsed, prop("min"), prop("max"))) {
                    reject("range");
                    return;
                }
                if (prop("isDateUnavailable")?.(parsed)) {
                    reject("unavailable");
                    return;
                }
                const mode = prop("selectionMode") ?? "single";
                const prev = context.get("value");
                let next: DateValue[];
                if (mode === "single") {
                    next = [parsed];
                } else if (mode === "multiple") {
                    const copy = [...prev];
                    const targetIdx = index < copy.length ? index : copy.length;
                    copy[targetIdx] = parsed;
                    next = copy.filter((d, i) => {
                        if (i !== targetIdx && isSameDay(d, parsed)) {
                            return false;
                        }
                        return (
                            i === targetIdx ||
                            copy.findIndex((other) => isSameDay(other, d)) === i
                        );
                    });
                    const maxSelected = prop("maxSelectedDates");
                    if (
                        maxSelected !== undefined &&
                        next.length > maxSelected
                    ) {
                        reject("range");
                        return;
                    }
                } else {
                    if (index > 0 && prev.length === 0) {
                        next = [parsed];
                    } else {
                        next = [...prev];
                        next[index] = parsed;
                        if (
                            next.length === 2 &&
                            next[0] &&
                            next[1] &&
                            next[0].compare(next[1]) > 0
                        ) {
                            next = [next[1], next[0]];
                        }
                    }
                }
                const unchanged =
                    next.length === prev.length &&
                    next.every((d, i) => prev[i] && d.compare(prev[i]) === 0);
                context.set("focusedValue", parsed);
                context.set(
                    "startValue",
                    alignStartValue(
                        context.get("startValue"),
                        parsed,
                        prop("numOfMonths") ?? 1,
                    ),
                );
                if (unchanged) {
                    syncSingleInputValue(
                        context,
                        prop("onInputValueChange"),
                        formatDateWithProp(
                            parsed,
                            locale,
                            timeZone,
                            customFormat,
                        ),
                        index,
                    );
                    return;
                }
                syncInputValuesFromDates(
                    context,
                    prop("onInputValueChange"),
                    next,
                    locale,
                    timeZone,
                    customFormat,
                );
                context.set("value", next);
                prop("onValueChange")?.({
                    value: next,
                    valueAsString: next.map((d) =>
                        formatDateWithProp(d, locale, timeZone, customFormat),
                    ),
                    view: context.get("view"),
                });
            },
        },
    },
});
