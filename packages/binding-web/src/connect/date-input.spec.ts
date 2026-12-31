import { createTestMachine } from "@pureform/fsm-core/testing";
import * as dateInput from "@pureform/machines/date-input";
import { describe, expect, it, vi } from "vitest";

import { connectDateInputWeb } from "./date-input";

const normalize = (props: Record<string, unknown>) => props;

describe("connectDateInputWeb", () => {
    it("wires custom ids, translations, data-focus, and focus()", () => {
        const t = createTestMachine(dateInput.machine, {
            id: "web-di",
            locale: "en-US",
            ids: {
                root: "di-root",
                label: "di-label",
                control: "di-control",
                segmentGroup: (i) => `di-group-${i}`,
                segment: (type, i) => `di-seg-${i}-${type}`,
                hiddenInput: (i) => `di-hidden-${i}`,
            },
            translations: {
                segmentLabel: { month: "Month of year" },
                emptyValueText: "Not set",
            },
        });

        let api = connectDateInputWeb(t.service, normalize);
        expect(api.getRootProps().id).toBe("di-root");
        expect(api.getLabelProps().id).toBe("di-label");
        expect(api.getControlProps().id).toBe("di-control");
        expect(api.getSegmentGroupProps().id).toBe("di-group-0");
        expect(api.getHiddenInputProps().id).toBe("di-hidden-0");

        const monthSeg = api.getSegments().find((s) => s.type === "month")!;
        const segProps = api.getSegmentProps({ segment: monthSeg });
        expect(segProps.id).toBe("di-seg-0-month");
        expect(segProps["aria-label"]).toBe("Month of year");
        expect(segProps["aria-valuetext"]).toBe("Not set");

        // focus() falls back to FSM focus when no DOM element is attached
        api.focus();
        api = connectDateInputWeb(t.service, normalize);
        expect(api.focused).toBe(true);
        expect(api.getRootProps()["data-focus"]).toBe("");
        expect(api.getSegmentProps({ segment: monthSeg })["data-focus"]).toBe(
            "",
        );
        t.service.stop();
    });

    it("handles keyboard stepping and dayPeriod A/P keys for time segments", () => {
        const t = createTestMachine(dateInput.machine, {
            id: "web-di-time",
            locale: "en-US",
            granularity: "minute",
            hourCycle: 12,
        });

        // Fill date + time via segment typing: 08/17/2026 09:30 AM
        for (const [segmentType, digits] of [
            ["month", "08"],
            ["day", "17"],
            ["year", "2026"],
            ["hour", "09"],
            ["minute", "30"],
        ] as const) {
            t.service.send({ type: "SEGMENT.FOCUS", index: 0, segmentType });
            for (const digit of digits) {
                t.service.send({
                    type: "SEGMENT.TYPE_DIGIT",
                    index: 0,
                    segmentType,
                    digit,
                });
            }
        }
        t.service.send({
            type: "SEGMENT.SET_DAY_PERIOD",
            index: 0,
            dayPeriod: "AM",
        });

        const api = connectDateInputWeb(t.service, normalize);
        expect(api.valueAsString[0]).toMatch(/^2026-08-17T09:30:/);
        const dayPeriodSeg = api
            .getSegments()
            .find((s) => s.type === "dayPeriod")!;
        const dpProps = api.getSegmentProps({ segment: dayPeriodSeg });
        expect(dpProps.inputMode).toBe("text");

        const onKeyDown = dpProps.onKeyDown as (event: KeyboardEvent) => void;
        const fakeEl = {} as HTMLElement;
        const preventDefault = vi.fn();
        onKeyDown({
            key: "p",
            metaKey: false,
            ctrlKey: false,
            altKey: false,
            currentTarget: fakeEl,
            preventDefault,
        } as unknown as KeyboardEvent);

        expect(preventDefault).toHaveBeenCalled();
        expect(
            connectDateInputWeb(t.service, normalize).valueAsString[0],
        ).toMatch(/^2026-08-17T21:30:/);

        // Press 'a' switches back to AM
        onKeyDown({
            key: "a",
            metaKey: false,
            ctrlKey: false,
            altKey: false,
            currentTarget: fakeEl,
            preventDefault,
        } as unknown as KeyboardEvent);
        expect(
            connectDateInputWeb(t.service, normalize).valueAsString[0],
        ).toMatch(/^2026-08-17T09:30:/);
        t.service.stop();
    });
});
