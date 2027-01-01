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

    it("discovers decimal separator independently of display rounding", () => {
        expect(parseNumber("12,5%", "de-DE", { style: "percent" })).toBe(0.125);
        expect(
            parseNumber("1.234,5", "de-DE", { maximumFractionDigits: 0 }),
        ).toBe(1234.5);
    });

    it("uses unformatted JS parsing when formatOptions is omitted", () => {
        expect(parseNumber("1.5", "de-DE")).toBe(1.5);
        expect(parseNumber("1e-7", "de-DE")).toBe(1e-7);
        expect(parseNumber("-1.25e-7", "de-DE")).toBe(-1.25e-7);
        expect(parseNumber("1.5", "de-DE", {})).toBe(15);
        expect(parseNumber("1,5", "de-DE", {})).toBe(1.5);

        const t = createTestMachine(machine, {
            id: "unformatted-de",
            locale: "de-DE",
            defaultValue: "1.5",
            step: 0.5,
        });
        expect(connect(t.service).valueAsNumber).toBe(1.5);
        connect(t.service).increment();
        expect(connect(t.service).value).toBe("2");
        t.service.stop();
    });

    it("parses localized numerals emitted by Intl.NumberFormat", () => {
        const formatted = formatNumber(1234.5, "ar-EG", {
            maximumFractionDigits: 20,
        });
        expect(
            parseNumber(formatted, "ar-EG", { maximumFractionDigits: 20 }),
        ).toBe(1234.5);

        const negative = formatNumber(-42.5, "ar-EG", {
            maximumFractionDigits: 20,
        });
        expect(
            parseNumber(negative, "ar-EG", { maximumFractionDigits: 20 }),
        ).toBe(-42.5);

        const t = createTestMachine(machine, {
            id: "ar",
            locale: "ar-EG",
            formatOptions: { maximumFractionDigits: 20 },
            defaultValue: formatted,
        });
        connect(t.service).increment();
        expect(connect(t.service).valueAsNumber).toBe(1235.5);
        t.service.stop();
    });

    it("defaults step to 0.01 for percent style unless step is provided", () => {
        const implicit = createTestMachine(machine, {
            id: "pct-default",
            formatOptions: { style: "percent" },
            defaultValue: "10%",
        });
        expect(connect(implicit.service).step).toBe(0.01);
        connect(implicit.service).increment();
        expect(connect(implicit.service).valueAsNumber).toBe(0.11);
        implicit.service.stop();

        const explicit = createTestMachine(machine, {
            id: "pct-explicit",
            formatOptions: { style: "percent" },
            defaultValue: "10%",
            step: 0.05,
        });
        expect(connect(explicit.service).step).toBe(0.05);
        connect(explicit.service).increment();
        expect(connect(explicit.service).valueAsNumber).toBe(0.15);
        explicit.service.stop();
    });

    it("preserves mantissa precision for scientific notation steps", () => {
        const t = createTestMachine(machine, {
            id: "sci",
            defaultValue: "0",
            step: 1.25e-7,
        });
        connect(t.service).increment();
        expect(connect(t.service).valueAsNumber).toBe(1.25e-7);
        connect(t.service).increment();
        expect(connect(t.service).valueAsNumber).toBe(2.5e-7);
        connect(t.service).increment();
        expect(connect(t.service).valueAsNumber).toBe(3.75e-7);
        t.service.stop();

        const t2 = createTestMachine(machine, {
            id: "sci-1e-7",
            defaultValue: "0",
            step: 1e-7,
        });
        connect(t2.service).increment();
        expect(connect(t2.service).valueAsNumber).toBe(1e-7);
        t2.service.stop();
    });

    it("honors allowOverflow when stepping and spinning past min/max", () => {
        vi.useFakeTimers();
        const t = createTestMachine(machine, {
            id: "overflow",
            defaultValue: "10",
            min: 0,
            max: 10,
            allowOverflow: true,
        });

        expect(connect(t.service).canIncrement).toBe(true);
        connect(t.service).increment();
        expect(connect(t.service).valueAsNumber).toBe(11);
        expect(connect(t.service).isOutOfRange).toBe(true);

        t.service.send({ type: "TRIGGER.PRESS_DOWN", hint: "increment" });
        expect(connect(t.service).valueAsNumber).toBe(12);
        vi.advanceTimersByTime(300 + 50 * 3);
        expect(connect(t.service).valueAsNumber).toBeGreaterThanOrEqual(14);
        t.service.send({ type: "TRIGGER.PRESS_UP", hint: "increment" });

        connect(t.service).setValue(0);
        expect(connect(t.service).canDecrement).toBe(true);
        connect(t.service).decrement();
        expect(connect(t.service).valueAsNumber).toBe(-1);

        t.service.stop();
    });

    it("preserves decimal separator when formatOptions sets maximumSignificantDigits", () => {
        const t = createTestMachine(machine, {
            id: "sig-digits",
            locale: "de-DE",
            formatOptions: { maximumSignificantDigits: 3 },
        });
        connect(t.service).setValue(1.25);
        expect(connect(t.service).value).toBe("1,25");
        expect(connect(t.service).valueAsNumber).toBe(1.25);
        t.service.send({ type: "INPUT.FOCUS" });
        t.service.send({ type: "INPUT.BLUR" });
        expect(connect(t.service).value).toBe("1,25");
        expect(connect(t.service).valueAsNumber).toBe(1.25);
        t.service.stop();
    });

    it("supports smallStep, onValueCommit (blur / Enter / spin end), translations.valueText, and focus()", () => {
        vi.useFakeTimers();
        const onValueCommit = vi.fn();
        const onFocusChange = vi.fn();
        const t = createTestMachine(machine, {
            id: "ni-parity",
            defaultValue: "5",
            min: 0,
            max: 10,
            step: 1,
            smallStep: 0.25,
            translations: {
                valueText: (v) => `${v} units`,
            },
            onValueCommit,
            onFocusChange,
        });

        let api = connect(t.service);
        expect(api.smallStep).toBe(0.25);
        expect(api.valueText).toBe("5 units");
        expect(api.valueTextId).toBe("number-input:ni-parity:value-text");

        api.focus();
        expect(connect(t.service).focused).toBe(true);
        expect(onFocusChange).toHaveBeenCalledWith({
            focused: true,
            value: "5",
            valueAsNumber: 5,
        });

        api.increment(api.smallStep);
        expect(connect(t.service).value).toBe("5.25");

        // Enter / INPUT.COMMIT clamps and fires onValueCommit
        t.service.send({ type: "INPUT.CHANGE", value: "99" });
        t.service.send({ type: "INPUT.COMMIT" });
        expect(connect(t.service).value).toBe("10");
        expect(onValueCommit).toHaveBeenLastCalledWith({
            value: "10",
            valueAsNumber: 10,
        });

        // Blur fires onValueCommit
        t.service.send({ type: "INPUT.CHANGE", value: "4" });
        t.service.send({ type: "INPUT.BLUR" });
        expect(onValueCommit).toHaveBeenCalledTimes(2);
        expect(onValueCommit).toHaveBeenLastCalledWith({
            value: "4",
            valueAsNumber: 4,
        });

        // Spin end fires onValueCommit
        t.service.send({ type: "TRIGGER.PRESS_DOWN", hint: "increment" });
        vi.advanceTimersByTime(350);
        t.service.send({ type: "TRIGGER.PRESS_UP", hint: "increment" });
        expect(onValueCommit).toHaveBeenCalledTimes(3);

        // Default smallStep is step / 10
        const tDefault = createTestMachine(machine, {
            id: "ni-default-small",
            step: 2,
        });
        expect(connect(tDefault.service).smallStep).toBe(0.2);

        t.service.stop();
        tDefault.service.stop();
    });

    it("reports the normalized value to onValueCommit for a controlled input", () => {
        const onValueChange = vi.fn();
        const onValueCommit = vi.fn();
        const t = createTestMachine(machine, {
            id: "ni-controlled-commit",
            value: "99",
            max: 10,
            onValueChange,
            onValueCommit,
        });

        t.service.send({ type: "INPUT.COMMIT" });
        expect(onValueChange).toHaveBeenCalledWith({
            value: "10",
            valueAsNumber: 10,
        });
        expect(onValueCommit).toHaveBeenCalledWith({
            value: "10",
            valueAsNumber: 10,
        });
        // Controlled value remains unchanged until the owner updates the prop.
        expect(connect(t.service).value).toBe("99");

        t.service.stop();
    });

    it("commits one-shot trigger clicks when spinOnPress is false without duplicating on release", () => {
        const onValueCommit = vi.fn();
        const t = createTestMachine(machine, {
            id: "ni-no-spin-commit",
            defaultValue: "4",
            spinOnPress: false,
            focusInputOnChange: false,
            onValueCommit,
        });

        // Unfocused one-shot increment
        t.service.send({ type: "TRIGGER.PRESS_DOWN", hint: "increment" });
        t.service.send({ type: "TRIGGER.PRESS_UP", hint: "increment" });
        expect(connect(t.service).value).toBe("5");
        expect(onValueCommit).toHaveBeenCalledTimes(1);
        expect(onValueCommit).toHaveBeenLastCalledWith({
            value: "5",
            valueAsNumber: 5,
        });

        // Focused one-shot decrement
        t.service.send({ type: "INPUT.FOCUS" });
        t.service.send({ type: "TRIGGER.PRESS_DOWN", hint: "decrement" });
        t.service.send({ type: "TRIGGER.PRESS_UP", hint: "decrement" });
        expect(connect(t.service).value).toBe("4");
        expect(onValueCommit).toHaveBeenCalledTimes(2);
        expect(onValueCommit).toHaveBeenLastCalledWith({
            value: "4",
            valueAsNumber: 4,
        });

        t.service.stop();
    });

    it("commits the stepped value for controlled one-shot triggers without mutating controlled state", () => {
        const onValueChange = vi.fn();
        const onValueCommit = vi.fn();
        const t = createTestMachine(machine, {
            id: "ni-controlled-no-spin-commit",
            value: "4",
            spinOnPress: false,
            focusInputOnChange: false,
            onValueChange,
            onValueCommit,
        });

        t.service.send({ type: "TRIGGER.PRESS_DOWN", hint: "increment" });
        expect(onValueChange).toHaveBeenLastCalledWith({
            value: "5",
            valueAsNumber: 5,
        });
        expect(onValueCommit).toHaveBeenLastCalledWith({
            value: "5",
            valueAsNumber: 5,
        });
        expect(connect(t.service).value).toBe("4");

        t.service.send({ type: "INPUT.FOCUS" });
        t.service.send({ type: "TRIGGER.PRESS_DOWN", hint: "decrement" });
        expect(onValueChange).toHaveBeenLastCalledWith({
            value: "3",
            valueAsNumber: 3,
        });
        expect(onValueCommit).toHaveBeenLastCalledWith({
            value: "3",
            valueAsNumber: 3,
        });
        expect(connect(t.service).value).toBe("4");

        t.service.stop();
    });

    it("supports pointer scrubbing via SCRUBBER.START/MOVE/END with callbacks and range clamping", () => {
        const onScrubStart = vi.fn();
        const onScrubEnd = vi.fn();
        const onValueCommit = vi.fn();
        const t = createTestMachine(machine, {
            id: "ni-scrub",
            defaultValue: "10",
            min: 0,
            max: 20,
            step: 1,
            onScrubStart,
            onScrubEnd,
            onValueCommit,
        });

        expect(connect(t.service).scrubbing).toBe(false);
        expect(connect(t.service).scrubberId).toBe(
            "number-input:ni-scrub:scrubber",
        );

        t.service.send({ type: "SCRUBBER.START" });
        expect(connect(t.service).scrubbing).toBe(true);
        expect(onScrubStart).toHaveBeenCalledWith({
            value: "10",
            valueAsNumber: 10,
        });

        t.service.send({ type: "SCRUBBER.MOVE", delta: 3 });
        expect(connect(t.service).value).toBe("13");

        t.service.send({ type: "SCRUBBER.MOVE", delta: -5, step: 2 });
        expect(connect(t.service).value).toBe("3");

        t.service.send({ type: "SCRUBBER.MOVE", delta: 100 });
        expect(connect(t.service).value).toBe("20");

        t.service.send({ type: "SCRUBBER.END" });
        expect(connect(t.service).scrubbing).toBe(false);
        expect(t.service.state.get()).toBe("idle");
        expect(onScrubEnd).toHaveBeenCalledWith({
            value: "20",
            valueAsNumber: 20,
        });
        expect(onValueCommit).toHaveBeenCalledWith({
            value: "20",
            valueAsNumber: 20,
        });

        // When started from focused, SCRUBBER.END returns to focused
        t.service.send({ type: "INPUT.FOCUS" });
        t.service.send({ type: "SCRUBBER.START" });
        expect(connect(t.service).scrubbing).toBe(true);
        t.service.send({ type: "SCRUBBER.END" });
        expect(t.service.state.get()).toBe("focused");

        t.service.stop();
    });

    it("accumulates consecutive scrub moves while controlled updates are pending and invalidates caches on value replacement", () => {
        const onValueChange = vi.fn();
        const onScrubEnd = vi.fn();
        const onValueCommit = vi.fn();
        const t = createTestMachine(machine, {
            id: "ni-controlled-scrub",
            value: "10",
            min: 0,
            max: 20,
            step: 1,
            onValueChange,
            onScrubEnd,
            onValueCommit,
        });

        t.service.send({ type: "SCRUBBER.START" });
        t.service.send({ type: "SCRUBBER.MOVE", delta: 2 });
        t.service.send({ type: "SCRUBBER.MOVE", delta: 3 });
        t.service.send({ type: "SCRUBBER.END" });

        expect(onValueChange).toHaveBeenNthCalledWith(1, {
            value: "12",
            valueAsNumber: 12,
        });
        expect(onValueChange).toHaveBeenNthCalledWith(2, {
            value: "15",
            valueAsNumber: 15,
        });
        expect(onScrubEnd).toHaveBeenLastCalledWith({
            value: "15",
            valueAsNumber: 15,
        });
        expect(onValueCommit).toHaveBeenLastCalledWith({
            value: "15",
            valueAsNumber: 15,
        });
        expect(connect(t.service).value).toBe("10");

        // Replacing the value mid-scrub via VALUE.SET invalidates the scrub cache
        t.service.send({ type: "SCRUBBER.START" });
        t.service.send({ type: "SCRUBBER.MOVE", delta: 4 });
        t.service.send({ type: "VALUE.SET", value: "2" });
        t.service.send({ type: "SCRUBBER.END" });

        expect(onScrubEnd).toHaveBeenLastCalledWith({
            value: "10",
            valueAsNumber: 10,
        });
        expect(onValueCommit).toHaveBeenLastCalledWith({
            value: "10",
            valueAsNumber: 10,
        });

        // Reversing back to the controlled prop still notifies onValueChange
        onValueChange.mockClear();
        t.service.send({ type: "SCRUBBER.START" });
        t.service.send({ type: "SCRUBBER.MOVE", delta: 2 });
        t.service.send({ type: "SCRUBBER.MOVE", delta: -2 });
        t.service.send({ type: "SCRUBBER.END" });

        expect(onValueChange).toHaveBeenNthCalledWith(1, {
            value: "12",
            valueAsNumber: 12,
        });
        expect(onValueChange).toHaveBeenNthCalledWith(2, {
            value: "10",
            valueAsNumber: 10,
        });

        // INPUT.BLUR during controlled scrub normalizes pending scrub value for both callbacks
        t.service.send({ type: "SCRUBBER.START" });
        t.service.send({ type: "SCRUBBER.MOVE", delta: 2 });
        t.service.send({ type: "INPUT.BLUR" });
        expect(onValueCommit).toHaveBeenLastCalledWith({
            value: "12",
            valueAsNumber: 12,
        });
        expect(onScrubEnd).toHaveBeenLastCalledWith({
            value: "12",
            valueAsNumber: 12,
        });

        t.service.stop();
    });

    it("reconciles keyboard increments during scrubbing before reusing the scrub cache", () => {
        const t = createTestMachine(machine, {
            id: "ni-scrub-kbd",
            defaultValue: "10",
            min: 0,
            max: 20,
            step: 1,
        });

        t.service.send({ type: "SCRUBBER.START" });
        t.service.send({ type: "SCRUBBER.MOVE", delta: 2 });
        expect(connect(t.service).value).toBe("12");

        t.service.send({ type: "INPUT.INCREMENT" });
        expect(connect(t.service).value).toBe("13");

        t.service.send({ type: "SCRUBBER.MOVE", delta: 1 });
        expect(connect(t.service).value).toBe("14");

        t.service.stop();
    });

    it("preserves numeric defaultValue for non-round-trippable formats and preserves formatted defaults on FORM.RESET", () => {
        const accounting = createTestMachine(machine, {
            id: "ni-accounting",
            locale: "en-US",
            defaultValue: "-10",
            formatOptions: {
                style: "currency",
                currency: "USD",
                currencySign: "accounting",
            },
        });
        expect(connect(accounting.service).valueAsNumber).toBe(-10);
        accounting.service.stop();

        const currency = createTestMachine(machine, {
            id: "ni-currency-reset",
            locale: "en-US",
            defaultValue: "1234.5",
            formatOptions: { style: "currency", currency: "USD" },
        });
        expect(connect(currency.service).value).toBe("$1,234.50");
        currency.service.send({ type: "VALUE.SET", value: "99" });
        currency.service.send({ type: "FORM.RESET" });
        expect(connect(currency.service).value).toBe("$1,234.50");
        currency.service.stop();
    });
});
