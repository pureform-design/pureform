import {
    CalendarDate,
    CalendarDateTime,
    parseZonedDateTime,
} from "@internationalized/date";
import { createTestMachine } from "@pureform/fsm-core/testing";
import { describe, expect, it, vi } from "vitest";

import { connect, formatValueAsString, machine, parse } from ".";

describe("date-input machine", () => {
    it("round-trips ISO date, datetime, and zoned datetime strings via parse and formatValueAsString", () => {
        expect(formatValueAsString(parse("2026-08-17"))).toBe("2026-08-17");
        expect(formatValueAsString(parse("2026-08-17T14:30:45"))).toBe(
            "2026-08-17T14:30:45",
        );
        expect(
            formatValueAsString(
                parse("2026-08-17T14:30:00-04:00[America/New_York]"),
            ),
        ).toBe("2026-08-17T14:30:00-04:00[America/New_York]");
    });
    it("orders segments by locale", () => {
        const t = createTestMachine(machine, { id: "di", locale: "en-GB" });
        const editable = connect(t.service)
            .getSegments()
            .filter((s) => s.isEditable)
            .map((s) => s.type);
        expect(editable).toEqual(["day", "month", "year"]);
        t.service.stop();
    });

    it("assembles a full ISO date as digits are typed across segments", () => {
        const onValueChange = vi.fn();
        const t = createTestMachine(machine, {
            id: "di",
            locale: "en-US",
            onValueChange,
        });
        for (const d of ["0", "8"]) {
            t.service.send({
                type: "SEGMENT.TYPE_DIGIT",
                index: 0,
                segmentType: "month",
                digit: d,
            });
        }
        for (const d of ["1", "7"]) {
            t.service.send({
                type: "SEGMENT.TYPE_DIGIT",
                index: 0,
                segmentType: "day",
                digit: d,
            });
        }
        for (const d of ["2", "0", "2", "6"]) {
            t.service.send({
                type: "SEGMENT.TYPE_DIGIT",
                index: 0,
                segmentType: "year",
                digit: d,
            });
        }
        expect(connect(t.service).valueAsString).toEqual(["2026-08-17"]);
        expect(onValueChange).toHaveBeenLastCalledWith(
            expect.objectContaining({ valueAsString: ["2026-08-17"] }),
        );
        t.service.stop();
    });

    it("synchronizes partial fields when controlled value changes and preserves drafts when unchanged", () => {
        const t = createTestMachine(machine, {
            id: "di-ctrl",
            locale: "en-US",
            value: [new CalendarDate(2026, 8, 17)],
        });

        // External clear to [] resets segments to placeholders
        t.service.updateProps({ id: "di-ctrl", locale: "en-US", value: [] });
        const cleared = connect(t.service)
            .getSegments()
            .filter((s) => s.isEditable);
        expect(cleared.every((s) => s.isPlaceholder)).toBe(true);

        // User starts typing a draft month while controlled value remains []
        t.service.send({
            type: "SEGMENT.TYPE_DIGIT",
            index: 0,
            segmentType: "month",
            digit: "5",
        });
        // Re-render with a fresh empty array reference preserves the draft
        t.service.updateProps({ id: "di-ctrl", locale: "en-US", value: [] });
        const draftMonth = connect(t.service)
            .getSegments()
            .find((s) => s.type === "month");
        expect(draftMonth?.value).toBe(5);

        // External update to a new date syncs segments
        t.service.updateProps({
            id: "di-ctrl",
            locale: "en-US",
            value: [new CalendarDate(2027, 3, 9)],
        });
        const updated = connect(t.service)
            .getSegments()
            .filter((s) => s.isEditable)
            .map((s) => [s.type, s.value]);
        expect(updated).toEqual([
            ["month", 3],
            ["day", 9],
            ["year", 2027],
        ]);
        t.service.stop();
    });

    it("clamps partial day when stepping month and clamps undefined-day fallback", () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2026, 0, 31, 12));
        try {
            const t = createTestMachine(machine, {
                id: "di-clamp",
                locale: "en-US",
            });
            // Enter day 31, month 1, empty year, then step month up to Feb
            for (const d of ["3", "1"]) {
                t.service.send({
                    type: "SEGMENT.TYPE_DIGIT",
                    index: 0,
                    segmentType: "day",
                    digit: d,
                });
            }
            t.service.send({
                type: "SEGMENT.TYPE_DIGIT",
                index: 0,
                segmentType: "month",
                digit: "1",
            });
            t.service.send({
                type: "SEGMENT.STEP",
                index: 0,
                segmentType: "month",
                delta: 1,
            });
            const daySeg = connect(t.service)
                .getSegments()
                .find((s) => s.type === "day");
            expect(daySeg?.value).toBe(29);
            expect(daySeg?.maxValue).toBe(29);
            t.service.stop();

            // Undefined-day fallback on Feb (when today is Jan 31) is clamped to Feb max (29)
            const t2 = createTestMachine(machine, {
                id: "di-fallback",
                locale: "en-US",
            });
            t2.service.send({
                type: "SEGMENT.TYPE_DIGIT",
                index: 0,
                segmentType: "month",
                digit: "2",
            });
            t2.service.send({
                type: "SEGMENT.STEP",
                index: 0,
                segmentType: "day",
                delta: 1,
            });
            const fallbackDay = connect(t2.service)
                .getSegments()
                .find((s) => s.type === "day");
            expect(fallbackDay?.value).toBe(29);
            t2.service.stop();
        } finally {
            vi.useRealTimers();
        }
    });

    it("applies min, max, and isDateUnavailable before committing keyboard edits", () => {
        const onValueChange = vi.fn();
        const t = createTestMachine(machine, {
            id: "di-bounds",
            locale: "en-US",
            defaultValue: [new CalendarDate(2026, 8, 17)],
            min: new CalendarDate(2026, 8, 17),
            max: new CalendarDate(2026, 8, 20),
            isDateUnavailable: (d) => d.day === 19,
            onValueChange,
        });

        // Stepping below min is rejected
        t.service.send({
            type: "SEGMENT.STEP",
            index: 0,
            segmentType: "day",
            delta: -1,
        });
        expect(connect(t.service).valueAsString).toEqual(["2026-08-17"]);
        expect(onValueChange).not.toHaveBeenCalled();

        // Setting bound to min (day 1 < min) is rejected
        t.service.send({
            type: "SEGMENT.SET_BOUND",
            index: 0,
            segmentType: "day",
            bound: "min",
        });
        expect(connect(t.service).valueAsString).toEqual(["2026-08-17"]);
        expect(onValueChange).not.toHaveBeenCalled();

        // Stepping to an allowed date (18) succeeds
        t.service.send({
            type: "SEGMENT.STEP",
            index: 0,
            segmentType: "day",
            delta: 1,
        });
        expect(connect(t.service).valueAsString).toEqual(["2026-08-18"]);
        expect(onValueChange).toHaveBeenCalledTimes(1);

        // Stepping onto an unavailable date (19) is rejected
        t.service.send({
            type: "SEGMENT.STEP",
            index: 0,
            segmentType: "day",
            delta: 1,
        });
        expect(connect(t.service).valueAsString).toEqual(["2026-08-18"]);
        expect(onValueChange).toHaveBeenCalledTimes(1);

        // Typing a multi-digit allowed date (20) succeeds even though prefix "2" is < min
        t.service.send({
            type: "SEGMENT.TYPE_DIGIT",
            index: 0,
            segmentType: "day",
            digit: "2",
        });
        expect(connect(t.service).valueAsString).toEqual(["2026-08-18"]);
        t.service.send({
            type: "SEGMENT.TYPE_DIGIT",
            index: 0,
            segmentType: "day",
            digit: "0",
        });
        expect(connect(t.service).valueAsString).toEqual(["2026-08-20"]);
        expect(onValueChange).toHaveBeenCalledTimes(2);

        // Typing an out-of-range date (25 > max) does not commit
        t.service.send({
            type: "SEGMENT.TYPE_DIGIT",
            index: 0,
            segmentType: "day",
            digit: "2",
        });
        t.service.send({
            type: "SEGMENT.TYPE_DIGIT",
            index: 0,
            segmentType: "day",
            digit: "5",
        });
        expect(connect(t.service).valueAsString).toEqual(["2026-08-20"]);
        expect(onValueChange).toHaveBeenCalledTimes(2);
        t.service.stop();
    });

    it("preserves leading zeros while typing and formats month and day as two digits", () => {
        const t = createTestMachine(machine, {
            id: "di-pad",
            locale: "en-US",
        });
        t.service.send({
            type: "SEGMENT.FOCUS",
            index: 0,
            segmentType: "day",
        });
        t.service.send({
            type: "SEGMENT.TYPE_DIGIT",
            index: 0,
            segmentType: "day",
            digit: "0",
        });
        const afterZero = connect(t.service)
            .getSegments()
            .find((s) => s.type === "day");
        expect(afterZero?.text).toBe("0");
        expect(afterZero?.isPlaceholder).toBe(false);

        t.service.send({
            type: "SEGMENT.TYPE_DIGIT",
            index: 0,
            segmentType: "day",
            digit: "2",
        });
        t.service.send({ type: "SEGMENT.BLUR" });
        const afterTwo = connect(t.service)
            .getSegments()
            .find((s) => s.type === "day");
        expect(afterTwo?.text).toBe("02");
        expect(afterTwo?.value).toBe(2);
        t.service.stop();
    });

    // S1: Core API, placeholder, focus & formatting
    it("supports custom ids, translations, shouldForceLeadingZeros, valueAsDate, displayValues, formatter, allSegments, format, focus, onFocusChange, and getSegmentState", () => {
        const onFocusChange = vi.fn();
        const onPlaceholderChange = vi.fn();
        const placeholder = new CalendarDate(2025, 4, 5);
        const t = createTestMachine(machine, {
            id: "di-s1",
            locale: "en-US",
            ids: {
                root: "custom-root",
                label: "custom-label",
                control: "custom-control",
            },
            translations: {
                placeholder: { month: "MM", day: "DD", year: "YYYY" },
            },
            defaultPlaceholderValue: placeholder,
            shouldForceLeadingZeros: false,
            onFocusChange,
            onPlaceholderChange,
        });

        let api = connect(t.service);
        expect(api.rootId).toBe("custom-root");
        expect(api.labelId).toBe("custom-label");
        expect(api.controlId).toBe("custom-control");
        expect(api.focused).toBe(false);
        expect(api.placeholderValue.toString()).toBe("2025-04-05");
        expect(api.displayValues[0]?.toString()).toBe("2025-04-05");
        expect(api.formatter).toBeInstanceOf(Intl.DateTimeFormat);
        expect(api.allSegments).toHaveLength(1);
        expect(
            api.getSegments().find((s) => s.type === "month")?.placeholder,
        ).toBe("MM");

        // focus() transitions to focused and notifies onFocusChange
        api.focus();
        api = connect(t.service);
        expect(api.focused).toBe(true);
        expect(onFocusChange).toHaveBeenCalledWith({
            focused: true,
            activeSegment: "0:month",
        });

        const monthSeg = api.getSegments().find((s) => s.type === "month")!;
        expect(api.getSegmentState({ segment: monthSeg, index: 0 })).toEqual(
            expect.objectContaining({
                editable: true,
                focused: true,
                placeholder: true,
                type: "month",
            }),
        );

        // blur notifies onFocusChange(false)
        t.service.send({ type: "SEGMENT.BLUR" });
        expect(connect(t.service).focused).toBe(false);
        expect(onFocusChange).toHaveBeenLastCalledWith({
            focused: false,
            activeSegment: null,
        });

        // setPlaceholderValue updates placeholder and notifies callback
        api.setPlaceholderValue(new CalendarDate(2030, 6, 9));
        expect(onPlaceholderChange).toHaveBeenCalledWith({
            placeholderValue: new CalendarDate(2030, 6, 9),
        });
        expect(connect(t.service).placeholderValue.toString()).toBe(
            "2030-06-09",
        );

        // Stepping an empty month segment falls back to placeholderValue.month (6)
        t.service.send({
            type: "SEGMENT.STEP",
            index: 0,
            segmentType: "month",
            delta: 1,
        });
        api = connect(t.service);
        const steppedMonth = api.getSegments().find((s) => s.type === "month")!;
        // shouldForceLeadingZeros: false -> "6" instead of "06"
        expect(steppedMonth.text).toBe("6");

        // setValue exposes valueAsDate and format()
        api.setValue([new CalendarDate(2026, 8, 5)]);
        api = connect(t.service);
        expect(api.valueAsDate[0]).toBeInstanceOf(Date);
        expect(api.valueAsDate[0]?.getFullYear()).toBe(2026);
        expect(api.format(new CalendarDate(2026, 8, 5))).toBe("8/5/2026");
        expect(
            api.format(new CalendarDate(2026, 8, 5), {
                month: "long",
                day: "numeric",
                year: "numeric",
            }),
        ).toBe("August 5, 2026");
        t.service.stop();
    });

    // S2: Time granularity & segments
    it("supports granularity: minute/second with 24-hour cycle and builds CalendarDateTime", () => {
        const onValueChange = vi.fn();
        const t = createTestMachine(machine, {
            id: "di-time-24",
            locale: "en-US",
            granularity: "second",
            hourCycle: 24,
            onValueChange,
        });

        const api0 = connect(t.service);
        expect(api0.granularity).toBe("second");
        expect(api0.hourCycle).toBe(24);
        const editableTypes = api0
            .getSegments()
            .filter((s) => s.isEditable)
            .map((s) => s.type);
        expect(editableTypes).toEqual([
            "month",
            "day",
            "year",
            "hour",
            "minute",
            "second",
        ]);

        // Set a CalendarDateTime and step hour/minute/second with wrapping
        const dt = new CalendarDateTime(2026, 8, 17, 23, 59, 59);
        api0.setValue([dt]);
        expect(connect(t.service).valueAsString).toEqual([
            "2026-08-17T23:59:59",
        ]);

        // Hour 23 + 1 wraps to 0
        t.service.send({
            type: "SEGMENT.STEP",
            index: 0,
            segmentType: "hour",
            delta: 1,
        });
        expect(connect(t.service).valueAsString).toEqual([
            "2026-08-17T00:59:59",
        ]);

        // Minute 59 + 1 wraps to 0
        t.service.send({
            type: "SEGMENT.STEP",
            index: 0,
            segmentType: "minute",
            delta: 1,
        });
        expect(connect(t.service).valueAsString).toEqual([
            "2026-08-17T00:00:59",
        ]);

        // Second 59 + 1 wraps to 0
        t.service.send({
            type: "SEGMENT.STEP",
            index: 0,
            segmentType: "second",
            delta: 1,
        });
        expect(connect(t.service).valueAsString).toEqual([
            "2026-08-17T00:00:00",
        ]);

        // Stepping hour -1 from 0 wraps to 23
        t.service.send({
            type: "SEGMENT.STEP",
            index: 0,
            segmentType: "hour",
            delta: -1,
        });
        expect(connect(t.service).valueAsString).toEqual([
            "2026-08-17T23:00:00",
        ]);
        t.service.stop();
    });

    it("supports 12-hour cycle with dayPeriod stepping and AM/PM setting", () => {
        const t = createTestMachine(machine, {
            id: "di-time-12",
            locale: "en-US",
            granularity: "minute",
            hourCycle: 12,
            defaultValue: [new CalendarDateTime(2026, 8, 17, 14, 30, 0)],
        });

        let api = connect(t.service);
        const segs = api.getSegments();
        expect(segs.find((s) => s.type === "hour")?.value).toBe(2);
        expect(segs.find((s) => s.type === "hour")?.minValue).toBe(1);
        expect(segs.find((s) => s.type === "hour")?.maxValue).toBe(12);
        expect(segs.find((s) => s.type === "dayPeriod")?.value).toBe(1); // PM

        // Toggle dayPeriod PM -> AM shifts 14:30 -> 02:30
        t.service.send({
            type: "SEGMENT.STEP",
            index: 0,
            segmentType: "dayPeriod",
            delta: 1,
        });
        api = connect(t.service);
        expect(api.valueAsString).toEqual(["2026-08-17T02:30:00"]);
        expect(
            api.getSegments().find((s) => s.type === "dayPeriod")?.value,
        ).toBe(0);

        // Explicit SET_DAY_PERIOD PM shifts 02:30 -> 14:30
        t.service.send({
            type: "SEGMENT.SET_DAY_PERIOD",
            index: 0,
            dayPeriod: "PM",
        });
        expect(connect(t.service).valueAsString).toEqual([
            "2026-08-17T14:30:00",
        ]);

        // Typing hour "12" in PM keeps 12:30 (noon)
        t.service.send({
            type: "SEGMENT.FOCUS",
            index: 0,
            segmentType: "hour",
        });
        t.service.send({
            type: "SEGMENT.TYPE_DIGIT",
            index: 0,
            segmentType: "hour",
            digit: "1",
        });
        t.service.send({
            type: "SEGMENT.TYPE_DIGIT",
            index: 0,
            segmentType: "hour",
            digit: "2",
        });
        expect(connect(t.service).valueAsString).toEqual([
            "2026-08-17T12:30:00",
        ]);
        t.service.stop();
    });

    it("supports ZonedDateTime timeZoneName segment and hideTimeZone prop", () => {
        const zoned = parseZonedDateTime(
            "2026-08-17T14:30:00-07:00[America/Los_Angeles]",
        );
        const t1 = createTestMachine(machine, {
            id: "di-zoned",
            locale: "en-US",
            granularity: "minute",
            defaultValue: [zoned],
        });
        const segsWithTz = connect(t1.service).getSegments();
        const tzSeg = segsWithTz.find((s) => s.type === "timeZoneName");
        expect(tzSeg).toBeDefined();
        expect(tzSeg?.isEditable).toBe(false);
        expect(tzSeg?.text.length).toBeGreaterThan(0);

        // Stepping minute preserves ZonedDateTime
        t1.service.send({
            type: "SEGMENT.STEP",
            index: 0,
            segmentType: "minute",
            delta: 1,
        });
        expect(connect(t1.service).valueAsString[0]).toContain(
            "[America/Los_Angeles]",
        );
        expect(connect(t1.service).valueAsString[0]).toContain("14:31:00");
        t1.service.stop();

        // hideTimeZone omits timeZoneName segment
        const t2 = createTestMachine(machine, {
            id: "di-zoned-hidden",
            locale: "en-US",
            granularity: "minute",
            hideTimeZone: true,
            defaultValue: [zoned],
        });
        expect(
            connect(t2.service)
                .getSegments()
                .find((s) => s.type === "timeZoneName"),
        ).toBeUndefined();
        t2.service.stop();
    });

    it("preserves milliseconds in format, steps across DST spring-forward gaps, and preserves date-only time drafts", () => {
        const msMachine = createTestMachine(machine, {
            id: "di-ms",
            locale: "en-US",
            granularity: "second",
        });
        expect(
            connect(msMachine.service).format(
                new CalendarDateTime(2026, 8, 17, 14, 30, 45, 123),
                { second: "numeric", fractionalSecondDigits: 3 },
            ),
        ).toContain("45.123");
        msMachine.service.stop();

        const gapUp = createTestMachine(machine, {
            id: "di-dst-up",
            locale: "en-US",
            granularity: "minute",
            hourCycle: 24,
            defaultValue: [
                parseZonedDateTime(
                    "2026-03-08T01:30:00-08:00[America/Los_Angeles]",
                ),
            ],
        });
        gapUp.service.send({
            type: "SEGMENT.STEP",
            index: 0,
            segmentType: "hour",
            delta: 1,
        });
        expect(connect(gapUp.service).valueAsString[0]).toBe(
            "2026-03-08T03:30:00-07:00[America/Los_Angeles]",
        );
        gapUp.service.send({
            type: "SEGMENT.STEP",
            index: 0,
            segmentType: "hour",
            delta: -1,
        });
        expect(connect(gapUp.service).valueAsString[0]).toBe(
            "2026-03-08T01:30:00-08:00[America/Los_Angeles]",
        );
        gapUp.service.stop();

        const draftMachine = createTestMachine(machine, {
            id: "di-date-only-draft",
            locale: "en-US",
            granularity: "minute",
            hourCycle: 24,
            defaultValue: [new CalendarDate(2026, 8, 17)],
        });
        draftMachine.service.send({
            type: "SEGMENT.STEP",
            index: 0,
            segmentType: "hour",
            delta: 1,
        });
        expect(
            connect(draftMachine.service)
                .getSegments()
                .find((s) => s.type === "hour")?.isPlaceholder,
        ).toBe(false);
        expect(connect(draftMachine.service).displayValues[0]).toBeInstanceOf(
            CalendarDateTime,
        );
        draftMachine.service.send({
            type: "SEGMENT.STEP",
            index: 0,
            segmentType: "minute",
            delta: 1,
        });
        expect(connect(draftMachine.service).valueAsString[0]).toMatch(
            /^2026-08-17T\d{2}:\d{2}:00$/,
        );
        draftMachine.service.stop();

        const msStep = createTestMachine(machine, {
            id: "di-preserve-ms",
            locale: "en-US",
            granularity: "minute",
            defaultValue: [new CalendarDateTime(2026, 8, 17, 10, 30, 15, 123)],
        });
        msStep.service.send({
            type: "SEGMENT.STEP",
            index: 0,
            segmentType: "minute",
            delta: 1,
        });
        expect(
            (connect(msStep.service).value[0] as CalendarDateTime).millisecond,
        ).toBe(123);
        msStep.service.stop();
    });

    it("rejects day zero in datetime and zoned datetime strings", () => {
        expect(() => parse("2026-08-00")).toThrow(RangeError);
        expect(() => parse("2026-08-00T10:30:00")).toThrow(RangeError);
        expect(() => parse("2026-08-00T10:30:00[America/New_York]")).toThrow(
            RangeError,
        );
        expect(parse("2026-08-17T10:30:00")).toBeInstanceOf(CalendarDateTime);
        expect(parse("2026-08-17[UTC]").toString()).toContain("2026-08-17");
    });
});
