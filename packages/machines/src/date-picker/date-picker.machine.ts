import {
    CalendarDate,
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
    DatePickerSchema,
    DateValue,
    DateView,
    InputValueChangeDetails,
    InvalidInputReason,
} from "./date-picker.types";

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
    if (min && date.compare(min) < 0) return true;
    if (max && date.compare(max) > 0) return true;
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

const syncInputValue = (
    context: {
        get(key: "inputValue"): string;
        set(key: "inputValue", value: string): void;
    },
    onInputValueChange:
        | ((details: InputValueChangeDetails) => void)
        | undefined,
    next: string,
) => {
    if (context.get("inputValue") === next) return;
    context.set("inputValue", next);
    onInputValueChange?.({ inputValue: next });
};

export const machine = createMachine<DatePickerSchema>({
    props({ props }) {
        return {
            id: "",
            dir: "ltr",
            locale: "en-US",
            startOfWeek: 0,
            selectionMode: "single",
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
        const defaultFocused =
            prop("defaultFocusedValue") ??
            initialValues[0] ??
            getToday(prop("timeZone"));
        return {
            open: bindable<boolean>(() => ({
                defaultValue: Boolean(prop("inline") || prop("defaultOpen")),
                value: prop("inline") ? true : prop("open"),
            })),
            view: bindable<DateView>(() => ({
                defaultValue: prop("defaultView") ?? "day",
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
            hoveredValue: bindable<DateValue | null>(() => ({
                defaultValue: null,
            })),
            inputValue: bindable<string>(() => ({
                defaultValue: initialValues[0]
                    ? formatDateForLocale(initialValues[0], locale)
                    : "",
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
                context.set("value", initial);
                syncInputValue(
                    context,
                    prop("onInputValueChange"),
                    initial[0] ? formatDateForLocale(initial[0], locale) : "",
                );
                prop("onValueChange")?.({
                    value: initial,
                    valueAsString: initial.map((d) =>
                        formatDateForLocale(d, locale),
                    ),
                    view: context.get("view"),
                });
            },

            openPicker({ context, prop }) {
                context.set("open", true);
                const first = context.get("value")[0];
                if (first) {
                    context.set("focusedValue", first);
                }
                prop("onOpenChange")?.({ open: true });
            },

            closePicker({ context, refs, prop, event }) {
                const restore =
                    event.type === "CLOSE" && event.restoreFocus !== undefined
                        ? event.restoreFocus
                        : true;
                refs.set("restoreFocusOnClose", restore);
                context.set("open", false);
                prop("onOpenChange")?.({ open: false });
            },

            setView({ context, prop, event }) {
                if (event.type !== "VIEW.SET") return;
                if (context.get("view") === event.view) return;
                context.set("view", event.view);
                prop("onViewChange")?.({ view: event.view });
            },

            setFocusedValue({ context, prop, event }) {
                if (event.type !== "FOCUS.SET") return;
                context.set("focusedValue", event.value);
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
                prop("onFocusChange")?.({
                    focusedValue: next,
                    view: context.get("view"),
                    value: context.get("value"),
                });
            },

            setValue({ context, prop, event }) {
                if (event.type !== "VALUE.SET") return;
                const locale = prop("locale") ?? "en-US";
                context.set("value", event.value);
                syncInputValue(
                    context,
                    prop("onInputValueChange"),
                    event.value[0]
                        ? formatDateForLocale(event.value[0], locale)
                        : "",
                );
                prop("onValueChange")?.({
                    value: event.value,
                    valueAsString: event.value.map((d) =>
                        formatDateForLocale(d, locale),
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
                    next = exists
                        ? prev.filter((d) => !isSameDay(d, date))
                        : [...prev, date];
                } else {
                    next = [date];
                    shouldClose = true;
                }

                context.set("value", next);
                context.set("focusedValue", date);
                syncInputValue(
                    context,
                    prop("onInputValueChange"),
                    next[0] ? formatDateForLocale(next[0], locale) : "",
                );
                prop("onValueChange")?.({
                    value: next,
                    valueAsString: next.map((d) =>
                        formatDateForLocale(d, locale),
                    ),
                    view: context.get("view"),
                });

                if (shouldClose && !prop("inline") && prop("closeOnSelect")) {
                    send({ type: "CLOSE", restoreFocus: true });
                }
            },

            selectMonth({ context, prop, event }) {
                if (event.type !== "MONTH.SELECT") return;
                const focused = context.get("focusedValue");
                const next = focused.set({ month: event.month });
                context.set("focusedValue", next);
                context.set("view", "day");
                prop("onFocusChange")?.({
                    focusedValue: next,
                    view: "day",
                    value: context.get("value"),
                });
                prop("onViewChange")?.({ view: "day" });
            },

            selectYear({ context, prop, event }) {
                if (event.type !== "YEAR.SELECT") return;
                const focused = context.get("focusedValue");
                const next = focused.set({ year: event.year });
                context.set("focusedValue", next);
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
                syncInputValue(
                    context,
                    prop("onInputValueChange"),
                    event.value,
                );
            },

            syncInput({ context, event }) {
                if (event.type !== "INPUT.SYNC") return;
                context.set("inputValue", event.value);
            },

            commitInput({ context, prop, refs }) {
                refs.set("preservedInvalidInput", false);
                const locale = prop("locale") ?? "en-US";
                const current = context.get("inputValue");
                const raw = current.trim();
                if (!raw) {
                    syncInputValue(context, prop("onInputValueChange"), "");
                    if (context.get("value").length > 0) {
                        context.set("value", []);
                        prop("onValueChange")?.({
                            value: [],
                            valueAsString: [],
                            view: context.get("view"),
                        });
                    }
                    return;
                }
                const reject = (reason: InvalidInputReason) => {
                    prop("onInvalidInput")?.({ inputValue: current, reason });
                    if (prop("preserveInvalidInput")) {
                        refs.set("preservedInvalidInput", true);
                        return;
                    }
                    const committed = context.get("value")[0];
                    syncInputValue(
                        context,
                        prop("onInputValueChange"),
                        committed ? formatDateForLocale(committed, locale) : "",
                    );
                };
                const parsed = parseLocaleDateInput(raw, locale);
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
                    next = [
                        parsed,
                        ...prev.slice(1).filter((d) => d.compare(parsed) !== 0),
                    ];
                } else {
                    next = [...prev];
                    next[0] = parsed;
                    if (
                        next.length === 2 &&
                        next[0] &&
                        next[1] &&
                        next[0].compare(next[1]) > 0
                    ) {
                        next = [next[1], next[0]];
                    }
                }
                const unchanged =
                    next.length === prev.length &&
                    next.every((d, i) => prev[i] && d.compare(prev[i]) === 0);
                syncInputValue(
                    context,
                    prop("onInputValueChange"),
                    next[0] ? formatDateForLocale(next[0], locale) : "",
                );
                context.set("focusedValue", parsed);
                if (unchanged) return;
                context.set("value", next);
                prop("onValueChange")?.({
                    value: next,
                    valueAsString: next.map((d) =>
                        formatDateForLocale(d, locale),
                    ),
                    view: context.get("view"),
                });
            },
        },
    },
});
