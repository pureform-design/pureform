import { CalendarDate } from "@internationalized/date";
import { createTestMachine } from "@pureform/fsm-core/testing";
import { describe, expect, it, vi } from "vitest";

import { connect, machine } from ".";

describe("date-input machine", () => {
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
});
