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
});
