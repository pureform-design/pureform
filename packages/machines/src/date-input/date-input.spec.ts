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
});
