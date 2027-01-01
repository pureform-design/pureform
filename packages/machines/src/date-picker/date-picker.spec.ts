import { CalendarDateTime } from "@internationalized/date";
import { createService } from "@pureform/fsm-core";
import { createTestMachine } from "@pureform/fsm-core/testing";
import { describe, expect, it, vi } from "vitest";

import {
    connect,
    formatDateForLocale,
    machine,
    parse,
    parseLocaleDateInput,
    toISO,
} from ".";

describe("date-picker machine", () => {
    it("selects single dates and range dates", () => {
        const onValueChange = vi.fn();
        const t = createTestMachine(machine, {
            id: "dp",
            locale: "en-US",
            inline: true,
            defaultFocusedValue: parse("2026-08-17"),
            onValueChange,
        });

        t.service.send({ type: "DAY.SELECT", value: parse("2026-08-20") });
        expect(connect(t.service).value.map(toISO)).toEqual(["2026-08-20"]);
        expect(onValueChange).toHaveBeenCalledTimes(1);
        t.service.stop();

        const r = createTestMachine(machine, {
            id: "dpr",
            locale: "en-US",
            inline: true,
            selectionMode: "range",
            defaultFocusedValue: parse("2026-08-17"),
        });
        r.service.send({ type: "DAY.SELECT", value: parse("2026-08-21") });
        r.service.send({ type: "DAY.SELECT", value: parse("2026-08-17") });
        expect(connect(r.service).value.map(toISO)).toEqual([
            "2026-08-17",
            "2026-08-21",
        ]);
        expect(
            connect(r.service).getDayTableCellState({
                value: parse("2026-08-19"),
            }).inRange,
        ).toBe(true);
        r.service.stop();
    });

    it("navigates views and months", () => {
        const t = createTestMachine(machine, {
            id: "dp2",
            inline: true,
            defaultFocusedValue: parse("2026-08-17"),
        });

        t.service.send({ type: "VIEW.NEXT" });
        expect(connect(t.service).focusedValue.month).toBe(9);
        t.service.send({ type: "YEAR.SELECT", year: 2028 });
        expect(connect(t.service).focusedValue.year).toBe(2028);
        expect(connect(t.service).view).toBe("month");
        t.service.send({ type: "MONTH.SELECT", month: 3 });
        expect(connect(t.service).focusedValue.month).toBe(3);
        expect(connect(t.service).view).toBe("day");
        t.service.stop();
    });

    it("parses localized digits and preserves ISO input parsing", () => {
        const formatted = formatDateForLocale(parse("2026-08-17"), "ar-EG");
        const parsedAr = parseLocaleDateInput(formatted, "ar-EG");
        expect(parsedAr ? toISO(parsedAr) : null).toBe("2026-08-17");

        const parsedIso = parseLocaleDateInput("2026-08-17", "ar-EG");
        expect(parsedIso ? toISO(parsedIso) : null).toBe("2026-08-17");
    });

    it("round-trips Gregorian dates cleanly for non-Gregorian locales like th-TH", () => {
        const date = parse("2026-08-17");
        const formatted = formatDateForLocale(date, "th-TH");
        expect(formatted).toContain("2026");

        const t = createTestMachine(machine, {
            id: "dp-th",
            locale: "th-TH",
            defaultValue: [date],
        });
        t.service.send({ type: "INPUT.CHANGE", value: formatted });
        t.service.send({ type: "INPUT.COMMIT" });
        expect(connect(t.service).value.map(toISO)).toEqual(["2026-08-17"]);
        t.service.stop();
    });

    it("preserves other selected dates when committing input in range mode", () => {
        const t = createTestMachine(machine, {
            id: "dp-range",
            locale: "en-US",
            selectionMode: "range",
            defaultValue: [parse("2026-08-17"), parse("2026-08-21")],
        });

        t.service.send({ type: "INPUT.CHANGE", value: "08/18/2026" });
        t.service.send({ type: "INPUT.COMMIT" });
        expect(connect(t.service).value.map(toISO)).toEqual([
            "2026-08-18",
            "2026-08-21",
        ]);

        // Clearing input still clears the selection
        t.service.send({ type: "INPUT.CHANGE", value: "" });
        t.service.send({ type: "INPUT.COMMIT" });
        expect(connect(t.service).value).toEqual([]);
        t.service.stop();
    });

    it("reverts inputValue to the last committed date (or empty) when committing invalid, out-of-bounds, or unavailable text", () => {
        const empty = createTestMachine(machine, {
            id: "dp-invalid-empty",
            locale: "en-US",
        });
        empty.service.send({ type: "INPUT.CHANGE", value: "not-a-date" });
        empty.service.send({ type: "INPUT.COMMIT" });
        expect(empty.service.context.get("inputValue")).toBe("");
        expect(connect(empty.service).value).toEqual([]);

        empty.service.send({ type: "INPUT.CHANGE", value: "   " });
        empty.service.send({ type: "INPUT.COMMIT" });
        expect(empty.service.context.get("inputValue")).toBe("");
        empty.service.stop();

        const seeded = createTestMachine(machine, {
            id: "dp-invalid-seeded",
            locale: "en-US",
            defaultValue: [parse("2026-08-17")],
            min: parse("2026-08-01"),
            max: parse("2026-08-31"),
            isDateUnavailable: (d) => toISO(d) === "2026-08-20",
        });

        seeded.service.send({ type: "INPUT.CHANGE", value: "99/99/9999" });
        seeded.service.send({ type: "INPUT.COMMIT" });
        expect(seeded.service.context.get("inputValue")).toBe("08/17/2026");

        seeded.service.send({ type: "INPUT.CHANGE", value: "09/05/2026" });
        seeded.service.send({ type: "INPUT.COMMIT" });
        expect(seeded.service.context.get("inputValue")).toBe("08/17/2026");

        seeded.service.send({ type: "INPUT.CHANGE", value: "08/20/2026" });
        seeded.service.send({ type: "INPUT.COMMIT" });
        expect(seeded.service.context.get("inputValue")).toBe("08/17/2026");
        expect(connect(seeded.service).value.map(toISO)).toEqual([
            "2026-08-17",
        ]);
        seeded.service.stop();
    });

    it("preserves invalid input and notifies onInvalidInput and onInputValueChange when configured", () => {
        const onInvalidInput = vi.fn();
        const onInputValueChange = vi.fn();
        const t = createTestMachine(machine, {
            id: "dp-preserve",
            locale: "en-US",
            preserveInvalidInput: true,
            min: parse("2026-08-01"),
            max: parse("2026-08-31"),
            isDateUnavailable: (d) => toISO(d) === "2026-08-20",
            onInvalidInput,
            onInputValueChange,
        });

        t.service.send({ type: "INPUT.CHANGE", value: "not-a-date" });
        t.service.send({ type: "INPUT.COMMIT" });
        expect(t.service.context.get("inputValue")).toBe("not-a-date");
        expect(onInvalidInput).toHaveBeenLastCalledWith({
            inputValue: "not-a-date",
            reason: "format",
        });

        t.service.send({ type: "INPUT.CHANGE", value: "09/05/2026" });
        t.service.send({ type: "INPUT.COMMIT" });
        expect(t.service.context.get("inputValue")).toBe("09/05/2026");
        expect(onInvalidInput).toHaveBeenLastCalledWith({
            inputValue: "09/05/2026",
            reason: "range",
        });

        t.service.send({ type: "INPUT.CHANGE", value: "08/20/2026" });
        t.service.send({ type: "INPUT.COMMIT" });
        expect(t.service.context.get("inputValue")).toBe("08/20/2026");
        expect(onInvalidInput).toHaveBeenLastCalledWith({
            inputValue: "08/20/2026",
            reason: "unavailable",
        });

        expect(
            onInputValueChange.mock.calls.map(([d]) => d.inputValue),
        ).toEqual(["not-a-date", "09/05/2026", "08/20/2026"]);
        expect(connect(t.service).value).toEqual([]);
        t.service.stop();
    });

    it("returns only the weeks needed for the shown month unless fixedWeeks is set", () => {
        // February 2026 starts on Sunday and has 28 days (4 weeks).
        const feb = createTestMachine(machine, {
            id: "dp-feb",
            locale: "en-US",
            startOfWeek: 0,
            inline: true,
            defaultFocusedValue: parse("2026-02-11"),
        });
        expect(connect(feb.service).weeks).toHaveLength(4);
        // March 2026 starts on Sunday and has 31 days (5 weeks).
        feb.service.send({ type: "VIEW.NEXT" });
        expect(connect(feb.service).weeks).toHaveLength(5);
        // August 2026 starts on Saturday and has 31 days (6 weeks).
        feb.service.send({ type: "FOCUS.SET", value: parse("2026-08-17") });
        expect(connect(feb.service).weeks).toHaveLength(6);
        feb.service.stop();

        const fixed = createTestMachine(machine, {
            id: "dp-fixed",
            locale: "en-US",
            startOfWeek: 0,
            fixedWeeks: true,
            inline: true,
            defaultFocusedValue: parse("2026-02-11"),
        });
        expect(connect(fixed.service).weeks).toHaveLength(6);
        fixed.service.stop();
    });

    // S7: Range hover, bounds/views, presets, clear, time & announcements
    it("tracks hovered range state in range mode and clears hover on complete", () => {
        const t = createTestMachine(machine, {
            id: "dp-hover",
            locale: "en-US",
            inline: true,
            selectionMode: "range",
            defaultFocusedValue: parse("2026-08-17"),
        });

        t.service.send({ type: "DAY.SELECT", value: parse("2026-08-15") });
        t.service.send({ type: "HOVER.SET", value: parse("2026-08-20") });

        const api = connect(t.service);
        const startState = api.getDayTableCellState({
            value: parse("2026-08-15"),
        });
        const midState = api.getDayTableCellState({
            value: parse("2026-08-17"),
        });
        const endState = api.getDayTableCellState({
            value: parse("2026-08-20"),
        });
        expect(startState.inHoveredRange).toBe(true);
        expect(startState.firstInHoveredRange).toBe(true);
        expect(midState.inHoveredRange).toBe(true);
        expect(midState.firstInHoveredRange).toBe(false);
        expect(midState.lastInHoveredRange).toBe(false);
        expect(endState.inHoveredRange).toBe(true);
        expect(endState.lastInHoveredRange).toBe(true);

        // Completing range clears hovered state
        t.service.send({ type: "DAY.SELECT", value: parse("2026-08-20") });
        const after = connect(t.service);
        expect(after.hoveredValue).toBeNull();
        expect(
            after.getDayTableCellState({ value: parse("2026-08-17") })
                .inHoveredRange,
        ).toBe(false);
        expect(
            after.getDayTableCellState({ value: parse("2026-08-17") }).inRange,
        ).toBe(true);
        t.service.stop();
    });

    it("enforces minView, maxView, maxSelectedDates, and outsideDaySelectable", () => {
        const mv = createTestMachine(machine, {
            id: "dp-views",
            inline: true,
            minView: "month",
            maxView: "year",
            defaultFocusedValue: parse("2026-08-17"),
        });
        // Initial view clamped to minView ("month")
        expect(connect(mv.service).view).toBe("month");
        // Attempt to go to "day" view is ignored
        mv.service.send({ type: "VIEW.SET", view: "day" });
        expect(connect(mv.service).view).toBe("month");
        // Selecting a month when minView === "month" commits that month
        mv.service.send({ type: "MONTH.SELECT", month: 5 });
        expect(connect(mv.service).view).toBe("month");
        expect(connect(mv.service).value.map(toISO)).toEqual(["2026-05-01"]);
        mv.service.stop();

        const multi = createTestMachine(machine, {
            id: "dp-max-sel",
            inline: true,
            selectionMode: "multiple",
            maxSelectedDates: 2,
            outsideDaySelectable: true,
            defaultFocusedValue: parse("2026-08-17"),
        });
        // Outside day is selectable when outsideDaySelectable is true
        const outsideCell = connect(multi.service).getDayTableCellState({
            value: parse("2026-07-31"),
        });
        expect(outsideCell.outsideRange).toBe(true);
        expect(outsideCell.selectable).toBe(true);

        multi.service.send({ type: "DAY.SELECT", value: parse("2026-08-10") });
        multi.service.send({ type: "DAY.SELECT", value: parse("2026-08-11") });
        // 3rd selection is blocked by maxSelectedDates: 2
        multi.service.send({ type: "DAY.SELECT", value: parse("2026-08-12") });
        expect(connect(multi.service).value.map(toISO)).toEqual([
            "2026-08-10",
            "2026-08-11",
        ]);
        expect(
            connect(multi.service).getDayTableCellState({
                value: parse("2026-08-12"),
            }).selectable,
        ).toBe(false);
        // Deselecting an existing date still works
        multi.service.send({ type: "DAY.SELECT", value: parse("2026-08-10") });
        expect(connect(multi.service).value.map(toISO)).toEqual(["2026-08-11"]);
        multi.service.stop();
    });

    it("supports custom format/parse, selectToday, setTime, range presets, and translations/announcements", () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2026, 7, 17, 12)); // 2026-08-17 (Monday)
        try {
            const t = createTestMachine(machine, {
                id: "dp-custom",
                locale: "en-US",
                inline: true,
                format: (d) =>
                    `${d.year}.${String(d.month).padStart(2, "0")}.${String(d.day).padStart(2, "0")}`,
                parse: (str) => {
                    const m = str.match(/^(\d{4})\.(\d{2})\.(\d{2})$/);
                    return m ? parse(`${m[1]}-${m[2]}-${m[3]}`) : undefined;
                },
                translations: {
                    announcement: ({ visibleRangeText }) =>
                        `Showing ${visibleRangeText.formatted}`,
                },
                defaultFocusedValue: parse("2026-08-17"),
            });

            expect(connect(t.service).announcement).toBe("Showing August 2026");

            // Custom parse/format round-trip
            t.service.send({ type: "INPUT.CHANGE", value: "2026.08.22" });
            t.service.send({ type: "INPUT.COMMIT" });
            expect(connect(t.service).value.map(toISO)).toEqual(["2026-08-22"]);
            expect(connect(t.service).valueAsString).toEqual(["2026.08.22"]);

            // selectToday selects 2026-08-17
            connect(t.service).selectToday();
            expect(connect(t.service).value.map(toISO)).toEqual(["2026-08-17"]);

            // setTime upgrades selected date to CalendarDateTime
            connect(t.service).setTime({ hour: 15, minute: 45, second: 10 });
            expect(connect(t.service).value[0]?.toString()).toBe(
                "2026-08-17T15:45:10",
            );

            // Range presets
            const api = connect(t.service);
            expect(api.getRangePresetValue("last7Days").map(toISO)).toEqual([
                "2026-08-11",
                "2026-08-17",
            ]);
            expect(api.getRangePresetValue("thisMonth").map(toISO)).toEqual([
                "2026-08-01",
                "2026-08-31",
            ]);
            expect(api.getRangePresetValue("lastMonth").map(toISO)).toEqual([
                "2026-07-01",
                "2026-07-31",
            ]);
            expect(api.getRangePresetValue("thisQuarter").map(toISO)).toEqual([
                "2026-07-01",
                "2026-09-30",
            ]);
            expect(api.getRangePresetValue("thisYear").map(toISO)).toEqual([
                "2026-01-01",
                "2026-12-31",
            ]);
            t.service.stop();
        } finally {
            vi.useRealTimers();
        }
    });

    // S8: Multi-month, week numbers, selects, grids & multi-input
    it("supports numOfMonths, getOffset, getMonthWeeks, visibleRangeText, showWeekNumbers, getYearsGrid, and multi-input with fixOnBlur", () => {
        const t = createTestMachine(machine, {
            id: "dp-s8",
            locale: "en-US",
            inline: true,
            selectionMode: "range",
            numOfMonths: 2,
            showWeekNumbers: true,
            defaultFocusedValue: parse("2026-08-17"),
            min: parse("2020-01-01"),
            max: parse("2030-12-31"),
        });

        const api = connect(t.service);
        expect(api.numOfMonths).toBe(2);
        expect(api.showWeekNumbers).toBe(true);
        expect(toISO(api.visibleRange.start)).toBe("2026-08-01");
        expect(toISO(api.visibleRange.end)).toBe("2026-09-30");
        expect(api.visibleRangeText.formatted).toBe(
            "August 2026 - September 2026",
        );

        const nextMonth = api.getOffset({ months: 1 });
        expect(toISO(nextMonth.visibleRange.start)).toBe("2026-09-01");
        expect(toISO(nextMonth.visibleRange.end)).toBe("2026-09-30");
        expect(nextMonth.visibleRangeText.formatted).toBe("September 2026");

        // Focusing or selecting a day inside the second visible month keeps
        // visibleRange anchored on [Aug, Sep] instead of shifting to [Sep, Oct].
        t.service.send({ type: "FOCUS.SET", value: parse("2026-09-15") });
        expect(toISO(connect(t.service).visibleRange.start)).toBe("2026-08-01");
        expect(toISO(connect(t.service).visibleRange.end)).toBe("2026-09-30");
        t.service.send({ type: "DAY.SELECT", value: parse("2026-09-15") });
        t.service.send({ type: "DAY.SELECT", value: parse("2026-09-20") });
        expect(connect(t.service).value.map(toISO)).toEqual([
            "2026-09-15",
            "2026-09-20",
        ]);
        expect(toISO(connect(t.service).visibleRange.start)).toBe("2026-08-01");
        expect(toISO(connect(t.service).visibleRange.end)).toBe("2026-09-30");

        // Focusing past the visible window shifts startValue just enough to show it.
        t.service.send({ type: "FOCUS.SET", value: parse("2026-10-05") });
        expect(toISO(connect(t.service).visibleRange.start)).toBe("2026-09-01");
        expect(toISO(connect(t.service).visibleRange.end)).toBe("2026-10-31");

        // Restore anchor for the rest of the test.
        t.service.send({ type: "FOCUS.SET", value: parse("2026-08-17") });
        expect(toISO(connect(t.service).visibleRange.start)).toBe("2026-08-01");
        expect(nextMonth.weeks.length).toBeGreaterThanOrEqual(4);

        // Cell state respects custom visibleRange for offset month
        const septCellInOffset = api.getDayTableCellState({
            value: parse("2026-09-15"),
            visibleRange: nextMonth.visibleRange,
        });
        expect(septCellInOffset.outsideRange).toBe(false);
        expect(septCellInOffset.selectable).toBe(true);

        // Week numbers & getMonthWeeks
        const janWeeks = api.getMonthWeeks(parse("2026-01-01"));
        expect(api.getWeekNumber(janWeeks[0]!)).toBe(1);

        // Months/years lists and grids
        expect(api.getMonths()).toHaveLength(12);
        expect(api.getYears().map((y) => y.value)).toEqual([
            2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027, 2028, 2029, 2030,
        ]);
        const yearsGrid = api.getYearsGrid({ columns: 4 });
        expect(yearsGrid).toHaveLength(3);
        expect(yearsGrid.flat()).toHaveLength(12);

        // Multi-input (index 0 and index 1) in range mode
        t.service.send({ type: "INPUT.CHANGE", value: "08/10/2026", index: 0 });
        t.service.send({ type: "INPUT.COMMIT", index: 0 });
        t.service.send({ type: "INPUT.CHANGE", value: "08/25/2026", index: 1 });
        t.service.send({ type: "INPUT.COMMIT", index: 1 });
        expect(connect(t.service).value.map(toISO)).toEqual([
            "2026-08-10",
            "2026-08-25",
        ]);

        // fixOnBlur: false preserves invalid input without reverting
        t.service.send({ type: "INPUT.CHANGE", value: "bad-date", index: 1 });
        t.service.send({ type: "INPUT.COMMIT", index: 1, fixOnBlur: false });
        expect(t.service.context.get("inputValues")[1]).toBe("bad-date");
        t.service.stop();
    });

    it("validates setTime against min, max, and isDateUnavailable", () => {
        const onValueChange = vi.fn();
        const initial = new CalendarDateTime(2026, 8, 17, 16, 0);
        const t = createTestMachine(machine, {
            id: "dp-time-bounds",
            locale: "en-US",
            inline: true,
            defaultValue: [initial],
            defaultFocusedValue: initial,
            min: new CalendarDateTime(2026, 8, 17, 9, 0),
            max: new CalendarDateTime(2026, 8, 17, 17, 0),
            isDateUnavailable: (d) => "hour" in d && d.hour === 13,
            onValueChange,
        });

        connect(t.service).setTime({ hour: 18, minute: 0 });
        connect(t.service).setTime({ hour: 8, minute: 0 });
        connect(t.service).setTime({ hour: 13, minute: 0 });
        expect(connect(t.service).value).toEqual([initial]);
        expect(connect(t.service).focusedValue).toEqual(initial);
        expect(onValueChange).not.toHaveBeenCalled();

        connect(t.service).setTime({ hour: 15, minute: 30 });
        expect(connect(t.service).value).toEqual([
            new CalendarDateTime(2026, 8, 17, 15, 30),
        ]);
        expect(onValueChange).toHaveBeenCalledTimes(1);
        t.service.stop();
    });

    it("preserves selectionMode for terminal month and year commits", () => {
        const monthRange = createTestMachine(machine, {
            id: "dp-month-range",
            locale: "en-US",
            minView: "month",
            view: "month",
            selectionMode: "range",
            closeOnSelect: true,
            defaultOpen: true,
            defaultFocusedValue: parse("2026-08-01"),
        });

        monthRange.service.send({ type: "MONTH.SELECT", month: 9 });
        expect(connect(monthRange.service).value.map(toISO)).toEqual([
            "2026-09-01",
        ]);
        expect(connect(monthRange.service).open).toBe(true);

        monthRange.service.send({ type: "MONTH.SELECT", month: 7 });
        expect(connect(monthRange.service).value.map(toISO)).toEqual([
            "2026-07-01",
            "2026-09-01",
        ]);
        expect(connect(monthRange.service).open).toBe(false);
        monthRange.service.stop();

        const yearMultiple = createTestMachine(machine, {
            id: "dp-year-multiple",
            locale: "en-US",
            minView: "year",
            view: "year",
            selectionMode: "multiple",
            maxSelectedDates: 2,
            closeOnSelect: true,
            defaultOpen: true,
            defaultFocusedValue: parse("2026-01-01"),
        });

        yearMultiple.service.send({ type: "YEAR.SELECT", year: 2025 });
        yearMultiple.service.send({ type: "YEAR.SELECT", year: 2026 });
        yearMultiple.service.send({ type: "YEAR.SELECT", year: 2027 });
        expect(connect(yearMultiple.service).value.map(toISO)).toEqual([
            "2025-01-01",
            "2026-01-01",
        ]);
        expect(connect(yearMultiple.service).open).toBe(true);

        yearMultiple.service.send({ type: "YEAR.SELECT", year: 2025 });
        expect(connect(yearMultiple.service).value.map(toISO)).toEqual([
            "2026-01-01",
        ]);
        yearMultiple.service.stop();
    });

    it("handles date-only max in setTime, terminal maxSelectedDates cell states, and same-day multiple input deduplication", () => {
        const timeOnMax = createTestMachine(machine, {
            id: "dp-date-only-max",
            locale: "en-US",
            inline: true,
            defaultValue: [parse("2026-08-17")],
            max: parse("2026-08-17"),
        });
        connect(timeOnMax.service).setTime({ hour: 15, minute: 30 });
        expect(connect(timeOnMax.service).value).toEqual([
            new CalendarDateTime(2026, 8, 17, 15, 30),
        ]);
        timeOnMax.service.stop();

        const cappedMonth = createTestMachine(machine, {
            id: "dp-capped-month",
            locale: "en-US",
            inline: true,
            minView: "month",
            view: "month",
            selectionMode: "multiple",
            maxSelectedDates: 1,
            defaultFocusedValue: parse("2026-08-01"),
            defaultValue: [parse("2026-08-01")],
        });
        const monthApi = connect(cappedMonth.service);
        expect(monthApi.getMonthTableCellState({ value: 8 }).disabled).toBe(
            false,
        );
        expect(monthApi.getMonthTableCellState({ value: 9 }).disabled).toBe(
            true,
        );
        expect(monthApi.getMonthTableCellState({ value: 9 }).selectable).toBe(
            false,
        );
        cappedMonth.service.stop();

        const dedupeMultiple = createTestMachine(machine, {
            id: "dp-dedupe-multiple",
            locale: "en-US",
            inline: true,
            selectionMode: "multiple",
            defaultValue: [parse("2026-08-10"), parse("2026-08-17")],
            parse: () => new CalendarDateTime(2026, 8, 17, 15, 0),
        });
        dedupeMultiple.service.send({
            type: "INPUT.CHANGE",
            value: "08/17/2026 15:00",
            index: 0,
        });
        dedupeMultiple.service.send({ type: "INPUT.COMMIT", index: 0 });
        expect(connect(dedupeMultiple.service).value).toEqual([
            new CalendarDateTime(2026, 8, 17, 15, 0),
        ]);
        dedupeMultiple.service.stop();

        // setTime rejects out-of-capacity indices and maxSelectedDates overflow
        const cappedTime = createTestMachine(machine, {
            id: "dp-capped-time",
            locale: "en-US",
            inline: true,
            selectionMode: "multiple",
            maxSelectedDates: 1,
            defaultValue: [parse("2026-08-17")],
        });
        connect(cappedTime.service).setTime({ hour: 12, minute: 0 }, 1);
        connect(cappedTime.service).setTime({ hour: 12, minute: 0 }, 3);
        expect(connect(cappedTime.service).value).toHaveLength(1);
        cappedTime.service.stop();

        // Terminal month/year selection notifies onFocusChange
        const onFocusChange = vi.fn();
        const termMonth = createTestMachine(machine, {
            id: "dp-term-focus",
            locale: "en-US",
            inline: true,
            minView: "month",
            view: "month",
            defaultFocusedValue: parse("2026-08-01"),
            onFocusChange,
        });
        termMonth.service.send({ type: "MONTH.SELECT", month: 10 });
        expect(onFocusChange).toHaveBeenCalledWith(
            expect.objectContaining({ view: "month" }),
        );
        termMonth.service.stop();

        // Multiple-mode empty input commit removes only the indexed date
        const clearMultiple = createTestMachine(machine, {
            id: "dp-clear-multiple",
            locale: "en-US",
            inline: true,
            selectionMode: "multiple",
            defaultValue: [parse("2026-08-10"), parse("2026-08-17")],
        });
        clearMultiple.service.send({
            type: "INPUT.CHANGE",
            value: "",
            index: 2,
        });
        clearMultiple.service.send({ type: "INPUT.COMMIT", index: 2 });
        expect(connect(clearMultiple.service).value.map(toISO)).toEqual([
            "2026-08-10",
            "2026-08-17",
        ]);
        clearMultiple.service.send({
            type: "INPUT.CHANGE",
            value: "",
            index: 1,
        });
        clearMultiple.service.send({ type: "INPUT.COMMIT", index: 1 });
        expect(connect(clearMultiple.service).value.map(toISO)).toEqual([
            "2026-08-10",
        ]);
        clearMultiple.service.stop();
    });

    it("uses focused year for month/year headings across year boundaries and syncs visibleRange on INPUT.COMMIT", () => {
        const multi = createTestMachine(machine, {
            id: "dp-year-boundary",
            locale: "en-US",
            inline: true,
            numOfMonths: 2,
            defaultFocusedValue: parse("2027-12-15"),
        });
        multi.service.send({ type: "FOCUS.SET", value: parse("2028-01-10") });
        multi.service.send({ type: "VIEW.SET", view: "month" });
        expect(connect(multi.service).visibleRangeText.formatted).toBe("2028");
        multi.service.send({ type: "VIEW.SET", view: "year" });
        expect(connect(multi.service).visibleRangeText.formatted).toBe(
            "2028 - 2039",
        );

        // Committing an input in a different month updates visibleRange anchor
        multi.service.send({ type: "VIEW.SET", view: "day" });
        multi.service.send({ type: "INPUT.CHANGE", value: "05/10/2029" });
        multi.service.send({ type: "INPUT.COMMIT" });
        expect(toISO(connect(multi.service).visibleRange.start)).toBe(
            "2029-04-01",
        );
        expect(toISO(connect(multi.service).visibleRange.end)).toBe(
            "2029-05-31",
        );
        multi.service.stop();
    });

    it("synchronizes startValue when numOfMonths shrinks around focusedValue", () => {
        let numOfMonths = 3;
        const svc = createService(machine, {
            getProps: () => ({
                id: "dp-dynamic-months",
                locale: "en-US",
                inline: true,
                numOfMonths,
                defaultFocusedValue: parse("2026-08-01"),
            }),
        });
        svc.start();
        svc.send({
            type: "FOCUS.SET",
            value: parse("2026-10-05"),
        });
        expect(toISO(connect(svc).visibleRange.start)).toBe("2026-08-01");

        numOfMonths = 2;
        svc.flushWatch();
        expect(toISO(connect(svc).visibleRange.start)).toBe("2026-09-01");
        // Selecting a day in September (already visible) should not jump the visible range.
        svc.send({
            type: "DAY.SELECT",
            value: parse("2026-09-10"),
        });
        expect(toISO(connect(svc).visibleRange.start)).toBe("2026-09-01");
        expect(toISO(connect(svc).visibleRange.end)).toBe("2026-10-31");
        svc.stop();
    });
});
