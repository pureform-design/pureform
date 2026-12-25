import { CalendarDate } from "@internationalized/date";

import {
    formatDateForLocale,
    getMonthWeeks,
    getToday,
    isDateOutOfBounds,
    isSameDay,
    isWeekend,
} from "./date-picker.machine";
import type {
    DatePickerApi,
    DatePickerService,
    DayTableCellProps,
    DayTableCellState,
    TableCellProps,
    TableCellState,
    WeekDay,
} from "./date-picker.types";

export function connect(service: DatePickerService): DatePickerApi {
    const { context, prop, send } = service;
    const id = prop("id");
    const ids = prop("ids");
    const locale = prop("locale") ?? "en-US";
    const startOfWeek = prop("startOfWeek") ?? 0;
    const selectionMode = prop("selectionMode") ?? "single";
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

    const weeks = getMonthWeeks(
        focusedValue,
        startOfWeek,
        Boolean(prop("fixedWeeks")),
    );
    const firstWeek = weeks[0]!;
    const weekDays: WeekDay[] = firstWeek.map((day) => ({
        value: day,
        short: formatDateForLocale(day, locale, { weekday: "short" }),
        long: formatDateForLocale(day, locale, { weekday: "long" }),
        narrow: formatDateForLocale(day, locale, { weekday: "narrow" }),
    }));

    const valueAsString = value.map((d) => formatDateForLocale(d, locale));

    return {
        open,
        view,
        value,
        valueAsString,
        focusedValue,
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
        positionerId: ids?.positioner ?? `date-picker:${id}:positioner`,
        contentId: ids?.content ?? `date-picker:${id}:content`,
        weekDays,
        weeks,

        format(date, opts) {
            return formatDateForLocale(date, locale, opts);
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

        setFocusedValue(next) {
            send({ type: "FOCUS.SET", value: next });
        },

        setView(next) {
            send({ type: "VIEW.SET", view: next });
        },

        getDayTableCellState(props: DayTableCellProps): DayTableCellState {
            const cell = props.value;
            const outsideRange =
                cell.month !== focusedValue.month ||
                cell.year !== focusedValue.year;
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
            if (selectionMode === "range" && value.length > 0) {
                const start = value[0]!;
                const end = value[1] ?? hoveredValue;
                if (end) {
                    const lo = start.compare(end) <= 0 ? start : end;
                    const hi = start.compare(end) <= 0 ? end : start;
                    inRange = cell.compare(lo) >= 0 && cell.compare(hi) <= 0;
                    firstInRange = isSameDay(cell, lo);
                    lastInRange = isSameDay(cell, hi);
                } else {
                    firstInRange = isSameDay(cell, start);
                }
            }

            const ariaLabel = formatDateForLocale(cell, locale, {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
            });

            return {
                invalid: outOfBounds || unavailable,
                disabled: cellDisabled || unavailable,
                selected,
                unavailable,
                outsideRange,
                inRange,
                firstInRange,
                lastInRange,
                today: isToday,
                weekend,
                formattedDate: String(cell.day),
                focused,
                ariaLabel,
                selectable: !cellDisabled && !unavailable && !outsideRange,
            };
        },

        getMonthTableCellState(props: TableCellProps): TableCellState {
            const cellDate = new CalendarDate(
                focusedValue.year,
                props.value,
                1,
            );
            const monthStart = cellDate;
            const monthEnd = cellDate.add({ months: 1 }).subtract({ days: 1 });
            const outOfBounds =
                Boolean(min && monthEnd.compare(min) < 0) ||
                Boolean(max && monthStart.compare(max) > 0);
            const cellDisabled =
                disabled || Boolean(props.disabled) || outOfBounds;
            const selected = value.some(
                (v) => v.year === focusedValue.year && v.month === props.value,
            );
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
            const outOfBounds =
                Boolean(min && yearEnd.compare(min) < 0) ||
                Boolean(max && yearStart.compare(max) > 0);
            const cellDisabled =
                disabled || Boolean(props.disabled) || outOfBounds;
            const selected = value.some((v) => v.year === props.value);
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

        getMonthsGrid(props?: {
            columns?: number;
            format?: "short" | "long" | "narrow";
        }) {
            const columns = props?.columns ?? 3;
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
    };
}
