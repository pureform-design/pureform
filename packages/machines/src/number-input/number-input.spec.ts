import { createTestMachine } from "@pureform/fsm-core/testing";
import { afterEach, describe, expect, it, vi } from "vitest";

import { connect, formatNumber, machine, parseNumber } from ".";

afterEach(() => {
    vi.useRealTimers();
});

describe("number-input machine", () => {
    it("steps within min/max limits and rounds floating-point steps", () => {
        const onValueChange = vi.fn();
        const t = createTestMachine(machine, {
            id: "ni",
            defaultValue: "0.1",
            min: 0,
            max: 0.4,
            step: 0.2,
            onValueChange,
        });

        let api = connect(t.service);
        expect(api.value).toBe("0.1");
        expect(api.valueAsNumber).toBe(0.1);
        expect(api.canIncrement).toBe(true);
        expect(api.canDecrement).toBe(true);

        api.increment();
        api = connect(t.service);
        expect(api.value).toBe("0.3");
        expect(api.valueAsNumber).toBe(0.3);

        api.increment();
        api = connect(t.service);
        expect(api.value).toBe("0.4");
        expect(api.canIncrement).toBe(false);
        expect(onValueChange).toHaveBeenLastCalledWith({
            value: "0.4",
            valueAsNumber: 0.4,
        });

        t.service.stop();
    });

    it("parses and formats values in locale", () => {
        expect(
            parseNumber("1.234,5", "de-DE", { maximumFractionDigits: 20 }),
        ).toBe(1234.5);
        expect(
            formatNumber(1235.5, "de-DE", { maximumFractionDigits: 20 }),
        ).toBe("1.235,5");

        const t = createTestMachine(machine, {
            id: "de",
            locale: "de-DE",
            formatOptions: { maximumFractionDigits: 20 },
            defaultValue: "1.234,5",
        });

        connect(t.service).increment();
        expect(connect(t.service).value).toBe("1.235,5");

        t.service.stop();
    });

    it("clamps typed values on blur unless allowOverflow is true", () => {
        const t = createTestMachine(machine, {
            id: "clamp",
            min: 0,
            max: 10,
            formatOptions: { maximumFractionDigits: 20 },
        });

        t.service.send({ type: "INPUT.FOCUS" });
        t.service.send({ type: "INPUT.CHANGE", value: "42" });
        expect(connect(t.service).value).toBe("42");
        expect(connect(t.service).isOutOfRange).toBe(true);
        expect(connect(t.service).invalid).toBe(true);

        t.service.send({ type: "INPUT.BLUR" });
        expect(connect(t.service).value).toBe("10");
        expect(connect(t.service).isOutOfRange).toBe(false);

        t.service.stop();
    });

    it("spins repeatedly when trigger is held and stops on release", () => {
        vi.useFakeTimers();
        const t = createTestMachine(machine, {
            id: "spin",
            defaultValue: "1",
            min: 0,
            max: 10,
        });

        t.service.send({ type: "TRIGGER.PRESS_DOWN", hint: "increment" });
        expect(connect(t.service).value).toBe("2");

        vi.advanceTimersByTime(300 + 50 * 3);
        expect(connect(t.service).valueAsNumber).toBeGreaterThanOrEqual(4);

        const beforeRelease = connect(t.service).valueAsNumber;
        t.service.send({ type: "TRIGGER.PRESS_UP", hint: "increment" });
        vi.advanceTimersByTime(300);
        expect(connect(t.service).valueAsNumber).toBe(beforeRelease);

        t.service.stop();
    });

    it("tracks fieldset disabled and resets value on FORM.RESET", () => {
        const t = createTestMachine(machine, {
            id: "form",
            defaultValue: "5",
        });

        connect(t.service).increment();
        expect(connect(t.service).value).toBe("6");

        t.service.send({ type: "FIELDSET.DISABLED_CHANGE", disabled: true });
        expect(connect(t.service).disabled).toBe(true);
        connect(t.service).increment();
        expect(connect(t.service).value).toBe("6");

        t.service.send({ type: "FORM.RESET" });
        expect(connect(t.service).value).toBe("5");

        t.service.stop();
    });
});
