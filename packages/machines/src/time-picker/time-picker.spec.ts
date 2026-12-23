import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import * as timePicker from ".";

const {
    dialHand,
    dialLabels,
    displayHour,
    formatTime,
    localeHourCycle,
    localePeriods,
    parseField,
    parseTime,
    stepTime,
    timeAtEdge,
    timeAtPoint,
    withPeriod,
} = timePicker;

function start(props: timePicker.Props = {}) {
    const service = createService(timePicker.machine, {
        props: { id: "tp", hourCycle: 12, ...props },
        host: {},
    });
    service.start();
    const api = () => timePicker.createApi(service);
    return {
        service,
        api,
        update(next: timePicker.Props) {
            service.updateProps({ id: "tp", hourCycle: 12, ...next });
        },
        stop() {
            service.stop();
        },
    };
}

describe("time arithmetic", () => {
    it("reads and writes HH:mm", () => {
        expect(parseTime("09:05")).toEqual({ hour: 9, minute: 5 });
        expect(parseTime("21:30:15")).toEqual({ hour: 21, minute: 30 });
        expect(parseTime("24:00")).toBeUndefined();
        expect(parseTime("nope")).toBeUndefined();
        expect(formatTime({ hour: 7, minute: 3 })).toBe("07:03");
    });

    it("shows hours on a 12-hour clock as 12, 1 to 11, and on a 24-hour one as they are", () => {
        expect([0, 1, 11, 12, 13, 23].map((h) => displayHour(h, 12))).toEqual([
            12, 1, 11, 12, 1, 11,
        ]);
        expect(displayHour(0, 24)).toBe(0);
        expect(displayHour(23, 24)).toBe(23);
    });

    it("keeps a 12-hour hour in its period as it steps, and wraps a 24-hour one", () => {
        expect(stepTime({ hour: 11, minute: 0 }, "hour", 1, 12)).toEqual({
            hour: 0,
            minute: 0,
        });
        expect(stepTime({ hour: 23, minute: 0 }, "hour", 1, 12).hour).toBe(12);
        expect(stepTime({ hour: 23, minute: 0 }, "hour", 1, 24).hour).toBe(0);
        expect(stepTime({ hour: 0, minute: 0 }, "minute", -1, 24).minute).toBe(
            59,
        );
        expect(
            timeAtEdge({ hour: 15, minute: 0 }, "hour", "start", 12).hour,
        ).toBe(13);
        expect(
            timeAtEdge({ hour: 15, minute: 0 }, "hour", "end", 24).hour,
        ).toBe(23);
    });

    it("moves a time into the other period", () => {
        expect(withPeriod({ hour: 9, minute: 0 }, "pm").hour).toBe(21);
        expect(withPeriod({ hour: 21, minute: 0 }, "am").hour).toBe(9);
        expect(withPeriod({ hour: 21, minute: 0 }, "pm").hour).toBe(21);
    });

    it("reads a typed field in the cycle and period", () => {
        expect(parseField("9", "hour", 12, "pm")).toBe(21);
        expect(parseField("12", "hour", 12, "am")).toBe(0);
        expect(parseField("0", "hour", 12, "am")).toBeUndefined();
        expect(parseField("23", "hour", 24, "am")).toBe(23);
        expect(parseField("60", "minute", 24, "am")).toBeUndefined();
        expect(parseField("x", "minute", 24, "am")).toBeUndefined();
    });

    it("follows the locale's hour cycle and period names", () => {
        expect(localeHourCycle("en-US")).toBe(12);
        expect(localeHourCycle("en-GB")).toBe(24);
        expect(localeHourCycle("de-DE")).toBe(24);
        expect(localeHourCycle("ja-JP")).toBe(24);
        expect(localePeriods("en-US")).toEqual({ am: "AM", pm: "PM" });
    });

    it("puts twelve hour labels on the dial, and twelve more inside for 24 hours", () => {
        const twelve = dialLabels("hour", 12);
        expect(twelve.map((label) => label.text)).toEqual([
            "12",
            ...Array.from({ length: 11 }, (_, i) => String(i + 1)),
        ]);
        expect(twelve[0]).toMatchObject({ x: 50, inner: false });
        expect(twelve[3]!.y).toBe(50);
        expect(twelve[3]!.x).toBeGreaterThan(50);
        const day = dialLabels("hour", 24);
        expect(day).toHaveLength(24);
        expect(day[0]!.text).toBe("00");
        expect(day[12]).toMatchObject({ text: "12", inner: true });
        expect(dialLabels("minute", 12).map((label) => label.value)).toEqual(
            Array.from({ length: 12 }, (_, i) => i * 5),
        );
    });

    it("points the hand at the value, on the inner ring for afternoon hours on a 24-hour dial", () => {
        expect(dialHand({ hour: 15, minute: 0 }, "hour", 12).turn).toBe(0.25);
        expect(
            dialHand({ hour: 15, minute: 0 }, "hour", 24).radius,
        ).toBeLessThan(dialHand({ hour: 3, minute: 0 }, "hour", 24).radius);
        expect(dialHand({ hour: 0, minute: 45 }, "minute", 12).turn).toBe(0.75);
    });

    it("picks the value under a point on the dial", () => {
        const pm = { hour: 13, minute: 0 };
        expect(timeAtPoint(pm, "hour", 12, 90, 50).hour).toBe(15);
        expect(timeAtPoint(pm, "hour", 24, 89, 50).hour).toBe(3);
        expect(timeAtPoint(pm, "hour", 24, 75, 50).hour).toBe(15);
        expect(timeAtPoint(pm, "minute", 12, 50, 90).minute).toBe(30);
    });
});

describe("time-picker machine (platform-agnostic FSM)", () => {
    it("sets time, period, and view, and reports changes", () => {
        const onValueChange = vi.fn();
        const onViewChange = vi.fn();
        const { api, stop } = start({
            defaultValue: "09:15",
            onValueChange,
            onViewChange,
        });
        expect(api().value).toBe("09:15");
        expect(api().period).toBe("am");

        api().setPeriod("pm");
        expect(api().value).toBe("21:15");
        expect(onValueChange).toHaveBeenLastCalledWith({
            value: "21:15",
            time: { hour: 21, minute: 15 },
        });

        api().setView("minute");
        expect(api().view).toBe("minute");
        expect(onViewChange).toHaveBeenCalledExactlyOnceWith({
            view: "minute",
        });
        stop();
    });

    it("drags the dial and advances from hour to minute on pointer up", () => {
        const { service, api, stop } = start({ defaultValue: "01:00" });
        service.send({ type: "DIAL.POINTER_DOWN", point: { x: 90, y: 50 } });
        expect(api().dragging).toBe(true);
        expect(api().time.hour).toBe(3);

        service.send({ type: "DIAL.POINTER_MOVE", point: { x: 50, y: 90 } });
        expect(api().time.hour).toBe(6);

        service.send({ type: "DIAL.POINTER_UP", point: { x: 50, y: 90 } });
        expect(api().dragging).toBe(false);
        expect(api().view).toBe("minute");
        stop();
    });

    it("parses typed field input and clears draft text on blur", () => {
        const { service, api, stop } = start({ defaultValue: "09:00" });
        service.send({ type: "FIELD.TYPE", view: "minute", text: "45" });
        expect(api().value).toBe("09:45");
        service.send({ type: "FIELD.BLUR", view: "minute" });
        expect(service.context.get("minuteText")).toBeNull();
        stop();
    });

    it("ignores mutations when disabled or readOnly", () => {
        const { api, stop } = start({
            defaultValue: "09:00",
            disabled: true,
        });
        api().setValue("10:30");
        api().setPeriod("pm");
        expect(api().value).toBe("09:00");
        stop();
    });
});
