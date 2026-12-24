import { createTestMachine } from "@pureform/fsm-core/testing";
import { describe, expect, it, vi } from "vitest";

import { connect, machine, parse, toISO } from ".";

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
});
