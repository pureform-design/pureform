import {
    CalendarDate,
    endOfMonth,
    getLocalTimeZone,
    startOfMonth,
} from "@internationalized/date";

import {
    alignStartValue,
    computeRangePresetValue,
    formatDateForLocale,
    formatDateWithProp,
    formatVisibleRangeText,
    getISOWeekNumber,
    getMonthWeeks,
    getToday,
    isDateOutOfBounds,
    isSameDay,
    isWeekend,
} from "./date-picker.machine";
import type {
    DatePickerApi,
    DatePickerOffset,
    DatePickerService,
    DateRangePreset,
    DateValue,
    DayTableCellProps,
    DayTableCellState,
    TableCellProps,
    TableCellState,
    TimeValue,
    WeekDay,
} from "./date-picker.types";

export function connect(service: DatePickerService): DatePickerApi {
    const { context, prop, send } = service;
    const id = prop("id");
    const ids = prop("ids");
    const locale = prop("locale") ?? "en-US";
    const timeZone = prop("timeZone") ?? getLocalTimeZone();
    const startOfWeek = prop("startOfWeek") ?? 0;
    const fixedWeeks = Boolean(prop("fixedWeeks"));
    const numOfMonths = Math.max(1, prop("numOfMonths") ?? 1);
    const showWeekNumbers = Boolean(prop("showWeekNumbers"));
    const outsideDaySelectable = Boolean(prop("outsideDaySelectable"));
    const maxSelectedDates = prop("maxSelectedDates");
    const selectionMode = prop("selectionMode") ?? "single";
    const customFormat = prop("format");
    const translations = prop("translations");
    const value = context.get("value");
    const focusedValue = context.get("focusedValue");
    const hoveredValue = context.get("hoveredValue");
    const view = context.get("view");
    const open = Boolean(prop("inline") || context.get("open"));
    const disabled =
        Boolean(prop("disabled")) || context.get("fieldsetDisabled");
    const readOnly = Boolean(prop("readOnly"));
    const min = prop("min");
    const max = prop("max");
    const isDateUnavailable = prop("isDateUnavailable");
    const todayDate = getToday(prop("timeZone"));

    const rangeStart = alignStartValue(
        context.get("startValue"),
        focusedValue,
        numOfMonths,
    );
    const rangeEnd = endOfMonth(rangeStart.add({ months: numOfMonths - 1 }));
    const visibleRange = { start: rangeStart, end: rangeEnd };
    const visibleRangeText = formatVisibleRangeText(
        view === "day" ? rangeStart : focusedValue,
        rangeEnd,
        view,
        locale,
    );

    const weeks = getMonthWeeks(rangeStart, startOfWeek, fixedWeeks);
    const firstWeek = weeks[0]!;
    const weekDays: WeekDay[] = firstWeek.map((day) => ({
        value: day,
        short: formatDateForLocale(day, locale, { weekday: "short" }),
        long: formatDateForLocale(day, locale, { weekday: "long" }),
        narrow: formatDateForLocale(day, locale, { weekday: "narrow" }),
    }));

    const announcement = translations?.announcement
        ? translations.announcement({ view, visibleRangeText, value })
        : visibleRangeText.formatted;

    const valueAsString = value.map((d) =>
        formatDateWithProp(d, locale, timeZone, customFormat),
    );

    return {
        open,
        view,
        value,
        valueAsString,
        focusedValue,
        hoveredValue,
        visibleRange,
        visibleRangeText,
        announcement,
        showWeekNumbers,
        numOfMonths,
        disabled,
        readOnly,
        required: Boolean(prop("required")),
        invalid: Boolean(prop("invalid")),
        dir: prop("dir") ?? "ltr",
        locale,
        selectionMode,
        rootId: ids?.root ?? `date-picker:${id}`,
        labelId: ids?.label ?? `date-picker:${id}:label`,
        controlId: ids?.control ?? `date-picker:${id}:control`,
        inputId: ids?.input ?? `date-picker:${id}:input`,
        triggerId: ids?.trigger ?? `date-picker:${id}:trigger`,
        clearTriggerId: ids?.clearTrigger ?? `date-picker:${id}:clear-trigger`,
        positionerId: ids?.positioner ?? `date-picker:${id}:positioner`,
        contentId: ids?.content ?? `date-picker:${id}:content`,
        monthSelectId: ids?.monthSelect ?? `date-picker:${id}:month-select`,
        yearSelectId: ids?.yearSelect ?? `date-picker:${id}:year-select`,
        weekDays,
        weeks,

        format(date, opts) {
            if (opts) {
                return formatDateForLocale(date, locale, opts);
            }
            return formatDateWithProp(date, locale, timeZone, customFormat);
        },

        setOpen(next) {
            send(next ? { type: "OPEN" } : { type: "CLOSE" });
        },

        setValue(next) {
            send({ type: "VALUE.SET", value: next });
        },

        clearValue() {
            send({ type: "VALUE.SET", value: [] });
        },

        selectToday() {
            send({ type: "TODAY.SELECT" });
        },

        setTime(time: TimeValue, index?: number) {
            send({ type: "TIME.SET", time, index });
        },

        setFocusedValue(next) {
            send({ type: "FOCUS.SET", value: next });
        },

        setView(next) {
            send({ type: "VIEW.SET", view: next });
        },

        getOffset(duration: {
            months?: number;
            years?: number;
        }): DatePickerOffset {
            const shifted = rangeStart.add(duration);
            const offsetStart = startOfMonth(
                new CalendarDate(shifted.year, shifted.month, 1),
            );
            const offsetEnd = endOfMonth(offsetStart);
            return {
                weeks: getMonthWeeks(offsetStart, startOfWeek, fixedWeeks),
                visibleRange: { start: offsetStart, end: offsetEnd },
                visibleRangeText: formatVisibleRangeText(
                    offsetStart,
                    offsetEnd,
                    "day",
                    locale,
                ),
            };
        },

        getMonthWeeks(from?: DateValue) {
            return getMonthWeeks(from ?? rangeStart, startOfWeek, fixedWeeks);
        },

        getWeekNumber(week: readonly DateValue[]): number {
            const ref = week[Math.floor(week.length / 2)] ?? week[0];
            return ref ? getISOWeekNumber(ref) : 1;
        },

        getRangePresetValue(preset: DateRangePreset): readonly DateValue[] {
            return computeRangePresetValue(
                preset,
                prop("timeZone"),
                startOfWeek,
            );
        },

        getDayTableCellState(props: DayTableCellProps): DayTableCellState {
            const cell = props.value;
            const outsideRange = props.visibleRange
                ? cell.compare(props.visibleRange.start) < 0 ||
                  cell.compare(props.visibleRange.end) > 0
                : cell.month !== rangeStart.month ||
                  cell.year !== rangeStart.year;
            const outOfBounds = isDateOutOfBounds(cell, min, max);
            const unavailable = Boolean(isDateUnavailable?.(cell));
            const cellDisabled =
                disabled || Boolean(props.disabled) || outOfBounds;
            const selected = value.some((v) => isSameDay(v, cell));
            const focused = isSameDay(focusedValue, cell);
            const isToday = isSameDay(todayDate, cell);
            const weekend = isWeekend(cell, locale);

            let inRange = false;
            let firstInRange = false;
            let lastInRange = false;
            let inHoveredRange = false;
            let firstInHoveredRange = false;
            let lastInHoveredRange = false;

            if (selectionMode === "range" && value.length > 0 && value[0]) {
                const start = value[0];
                const end = value[1] ?? hoveredValue;
                if (end) {
                    const lo = start.compare(end) <= 0 ? start : end;
                    const hi = start.compare(end) <= 0 ? end : start;
                    inRange = cell.compare(lo) >= 0 && cell.compare(hi) <= 0;
                    firstInRange = isSameDay(cell, lo);
                    lastInRange = isSameDay(cell, hi);
                    if (value.length === 1 && hoveredValue !== null) {
                        inHoveredRange = inRange;
                        firstInHoveredRange = firstInRange;
                        lastInHoveredRange = lastInRange;
                    }
                } else {
                    firstInRange = isSameDay(cell, start);
                }
            }

            const atMaxSelected =
                selectionMode === "multiple" &&
                !selected &&
                maxSelectedDates !== undefined &&
                value.length >= maxSelectedDates;

            const selectable =
                !cellDisabled &&
                !unavailable &&
                (!outsideRange || outsideDaySelectable) &&
                !atMaxSelected;

            const defaultAriaLabel = formatDateForLocale(cell, locale, {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
            });

            const state: DayTableCellState = {
                invalid: outOfBounds || unavailable,
                disabled: cellDisabled || unavailable || atMaxSelected,
                selected,
                unavailable,
                outsideRange,
                inRange,
                firstInRange,
                lastInRange,
                inHoveredRange,
                firstInHoveredRange,
                lastInHoveredRange,
                today: isToday,
                weekend,
                formattedDate: String(cell.day),
                focused,
                ariaLabel: defaultAriaLabel,
                selectable,
            };

            if (translations?.dayCell) {
                return {
                    ...state,
                    ariaLabel: translations.dayCell(state),
                };
            }

            return state;
        },

        getMonthTableCellState(props: TableCellProps): TableCellState {
            const cellDate = new CalendarDate(
                focusedValue.year,
                props.value,
                1,
            );
            const monthStart = cellDate;
            const monthEnd = cellDate.add({ months: 1 }).subtract({ days: 1 });
            const isTerminal = (prop("minView") ?? "day") === "month";
            const outOfBounds = isTerminal
                ? isDateOutOfBounds(cellDate, min, max)
                : Boolean(min && monthEnd.compare(min) < 0) ||
                  Boolean(max && monthStart.compare(max) > 0);
            const unavailable =
                isTerminal && Boolean(isDateUnavailable?.(cellDate));
            const selected = value.some(
                (v) => v.year === focusedValue.year && v.month === props.value,
            );
            const atMaxSelected =
                isTerminal &&
                selectionMode === "multiple" &&
                maxSelectedDates !== undefined &&
                value.length >= maxSelectedDates &&
                !selected;
            const cellDisabled =
                disabled ||
                Boolean(props.disabled) ||
                outOfBounds ||
                unavailable ||
                atMaxSelected;
            const focused = focusedValue.month === props.value;
            const valueText = formatDateForLocale(cellDate, locale, {
                month: "long",
                year: "numeric",
            });

            return {
                focused,
                selectable: !cellDisabled,
                selected,
                valueText,
                disabled: cellDisabled,
                value: cellDate,
            };
        },

        getYearTableCellState(props: TableCellProps): TableCellState {
            const cellDate = new CalendarDate(
                props.value,
                focusedValue.month,
                1,
            );
            const yearStart = new CalendarDate(props.value, 1, 1);
            const yearEnd = new CalendarDate(props.value, 12, 31);
            const isTerminal = (prop("minView") ?? "day") === "year";
            const outOfBounds = isTerminal
                ? isDateOutOfBounds(yearStart, min, max)
                : Boolean(min && yearEnd.compare(min) < 0) ||
                  Boolean(max && yearStart.compare(max) > 0);
            const unavailable =
                isTerminal && Boolean(isDateUnavailable?.(yearStart));
            const selected = value.some((v) => v.year === props.value);
            const atMaxSelected =
                isTerminal &&
                selectionMode === "multiple" &&
                maxSelectedDates !== undefined &&
                value.length >= maxSelectedDates &&
                !selected;
            const cellDisabled =
                disabled ||
                Boolean(props.disabled) ||
                outOfBounds ||
                unavailable ||
                atMaxSelected;
            const focused = focusedValue.year === props.value;

            return {
                focused,
                selectable: !cellDisabled,
                selected,
                valueText: String(props.value),
                disabled: cellDisabled,
                value: cellDate,
            };
        },

        getMonths(props?: { format?: "short" | "long" | "narrow" }) {
            const fmt = new Intl.DateTimeFormat(locale, {
                calendar: "gregory",
                timeZone: "UTC",
                month: props?.format ?? "long",
            });
            const list: { value: number; label: string }[] = [];
            for (let m = 1; m <= 12; m++) {
                list.push({
                    value: m,
                    label: fmt.format(new Date(Date.UTC(2024, m - 1, 15))),
                });
            }
            return list;
        },

        getYears() {
            const minYear =
                min?.year ?? Math.min(1900, max ? max.year - 100 : 1900);
            const maxYear =
                max?.year ?? Math.max(2100, min ? min.year + 100 : 2100);
            const list: { value: number; label: string }[] = [];
            for (let y = minYear; y <= maxYear; y++) {
                list.push({ value: y, label: String(y) });
            }
            return list;
        },

        getMonthsGrid(props?: {
            columns?: number;
            format?: "short" | "long" | "narrow";
        }) {
            const rawCols = props?.columns ?? 3;
            const columns =
                Number.isInteger(rawCols) && rawCols > 0 ? rawCols : 3;
            const fmt = new Intl.DateTimeFormat(locale, {
                calendar: "gregory",
                timeZone: "UTC",
                month: props?.format ?? "short",
            });
            const rows: { value: number; label: string }[][] = [];
            for (let m = 1; m <= 12; m += columns) {
                const row: { value: number; label: string }[] = [];
                for (let c = 0; c < columns && m + c <= 12; c++) {
                    const month = m + c;
                    row.push({
                        value: month,
                        label: fmt.format(
                            new Date(Date.UTC(2024, month - 1, 15)),
                        ),
                    });
                }
                rows.push(row);
            }
            return rows;
        },

        getYearsGrid(props?: { columns?: number }) {
            const rawCols = props?.columns ?? 4;
            const columns =
                Number.isInteger(rawCols) && rawCols > 0 ? rawCols : 4;
            const start = Math.floor(focusedValue.year / 12) * 12;
            const rows: { value: number; label: string }[][] = [];
            for (let i = 0; i < 12; i += columns) {
                const row: { value: number; label: string }[] = [];
                for (let c = 0; c < columns && i + c < 12; c++) {
                    const year = start + i + c;
                    row.push({ value: year, label: String(year) });
                }
                rows.push(row);
            }
            return rows;
        },
    };
}
