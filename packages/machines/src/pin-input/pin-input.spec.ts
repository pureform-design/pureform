import {
    createService,
    type Machine,
    type MachineProps,
    type MachineSchema,
} from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import * as pinInput from ".";

function createTestService<S extends MachineSchema>(
    machine: Machine<S>,
    initialProps: MachineProps<S>,
) {
    let currentProps = initialProps;
    const service = createService(machine, { props: currentProps });
    service.start();
    return {
        service,
        send: service.send,
        state: () => service.state.get(),
        context: <K extends keyof S["context"] & string>(key: K) =>
            service.context.get(key),
        updateProps: (next: MachineProps<S>) => {
            currentProps = { ...currentProps, ...next };
            service.updateProps(currentProps);
        },
        stop: () => service.stop(),
    };
}

describe("pin-input machine (headless)", () => {
    it("advances focus as characters are typed and fires onValueComplete", () => {
        const onValueComplete = vi.fn();
        const t = createTestService(pinInput.machine, {
            id: "code",
            count: 4,
            onValueComplete,
        });
        const api = () => pinInput.createApi(t.service);

        t.send({ type: "INPUT.FOCUS", index: 0 });
        expect(t.state()).toBe("focused");
        expect(api().focusedIndex).toBe(0);

        t.send({ type: "INPUT.CHANGE", index: 0, value: "1" });
        expect(api().focusedIndex).toBe(1);
        t.send({ type: "INPUT.CHANGE", index: 1, value: "2" });
        expect(api().focusedIndex).toBe(2);
        t.send({ type: "INPUT.CHANGE", index: 2, value: "3" });
        expect(api().focusedIndex).toBe(3);
        expect(onValueComplete).not.toHaveBeenCalled();

        t.send({ type: "INPUT.CHANGE", index: 3, value: "4" });
        expect(api().valueAsString).toBe("1234");
        expect(api().complete).toBe(true);
        expect(onValueComplete).toHaveBeenCalledWith({
            value: ["1", "2", "3", "4"],
            valueAsString: "1234",
        });
        t.stop();
    });

    it("clears previous cell and shifts remaining values on Backspace in an empty cell", () => {
        const t = createTestService(pinInput.machine, {
            id: "code",
            count: 4,
            defaultValue: ["1", "2", "", ""],
        });
        const api = () => pinInput.createApi(t.service);

        t.send({ type: "INPUT.FOCUS", index: 2 });
        t.send({ type: "INPUT.BACKSPACE", index: 2 });
        expect(api().value).toEqual(["1", "", "", ""]);
        expect(api().focusedIndex).toBe(1);

        // Backspace in a filled cell clears it without moving focus
        t.send({ type: "INPUT.FOCUS", index: 0 });
        t.send({ type: "INPUT.BACKSPACE", index: 0 });
        expect(api().value).toEqual(["", "", "", ""]);
        expect(api().focusedIndex).toBe(0);
        t.stop();
    });

    it("fills cells on paste and rejects invalid characters", () => {
        const onValueInvalid = vi.fn();
        const t = createTestService(pinInput.machine, {
            id: "code",
            count: 4,
            type: "numeric",
            onValueInvalid,
        });
        const api = () => pinInput.createApi(t.service);

        t.send({ type: "INPUT.FOCUS", index: 0 });
        t.send({ type: "INPUT.CHANGE", index: 0, value: "a" });
        expect(onValueInvalid).toHaveBeenCalledWith({ value: "a", index: 0 });
        expect(api().valueAsString).toBe("");

        t.send({ type: "INPUT.PASTE", index: 0, value: "9876" });
        expect(api().value).toEqual(["9", "8", "7", "6"]);
        expect(api().complete).toBe(true);
        t.stop();
    });

    it("follows dynamic count changes", () => {
        const t = createTestService(pinInput.machine, {
            id: "code",
            count: 4,
            defaultValue: ["1", "2"],
        });
        const api = () => pinInput.createApi(t.service);

        expect(api().items).toEqual([0, 1, 2, 3]);
        t.updateProps({ count: 6 });
        expect(api().items).toEqual([0, 1, 2, 3, 4, 5]);
        expect(api().value).toEqual(["1", "2", "", "", "", ""]);

        t.updateProps({ count: 3 });
        expect(api().items).toEqual([0, 1, 2]);
        expect(api().value).toEqual(["1", "2", ""]);
        t.stop();
    });

    it("navigates with arrows, Home, and End (respecting dir)", () => {
        const t = createTestService(pinInput.machine, {
            id: "code",
            count: 4,
            dir: "rtl",
        });
        const api = () => pinInput.createApi(t.service);

        t.send({ type: "INPUT.FOCUS", index: 1 });
        t.send({ type: "INPUT.ARROW_LEFT", index: 1 });
        expect(api().focusedIndex).toBe(2);
        t.send({ type: "INPUT.ARROW_RIGHT", index: 2 });
        expect(api().focusedIndex).toBe(1);
        t.send({ type: "INPUT.HOME" });
        expect(api().focusedIndex).toBe(0);
        t.send({ type: "INPUT.END" });
        expect(api().focusedIndex).toBe(3);
        t.stop();
    });

    it("blurs on complete when blurOnComplete is true", () => {
        const t = createTestService(pinInput.machine, {
            id: "code",
            count: 2,
            blurOnComplete: true,
        });
        t.send({ type: "INPUT.FOCUS", index: 0 });
        t.send({ type: "INPUT.CHANGE", index: 0, value: "1" });
        t.send({ type: "INPUT.CHANGE", index: 1, value: "2" });
        expect(t.state()).toBe("idle");
        expect(t.context("focusedIndex")).toBe(-1);
        t.stop();
    });

    it("blurs when a controlled value becomes complete and does not blur when rejected", () => {
        const t = createTestService(pinInput.machine, {
            id: "pin-controlled-blur",
            count: 2,
            value: ["1", ""],
            blurOnComplete: true,
        });
        t.send({ type: "INPUT.FOCUS", index: 1 });
        // Controlled owner rejects the change -> stays focused
        t.send({ type: "INPUT.CHANGE", index: 1, value: "2" });
        expect(t.state()).toBe("focused");
        expect(t.context("focusedIndex")).toBe(1);

        // Controlled owner accepts the completed value -> blurs
        t.service.updateProps({
            id: "pin-controlled-blur",
            count: 2,
            value: ["1", "2"],
            blurOnComplete: true,
        });
        expect(t.state()).toBe("idle");
        expect(t.context("focusedIndex")).toBe(-1);
        t.stop();
    });

    it("validates characters against custom pattern and applies sanitizeValue", () => {
        const onValueInvalid = vi.fn();
        const t = createTestService(pinInput.machine, {
            id: "pin-hex",
            count: 4,
            pattern: "^[0-9A-F]$",
            sanitizeValue: (value) => value.replace(/-/g, "").toUpperCase(),
            onValueInvalid,
        });
        const api = () => pinInput.createApi(t.service);

        t.send({ type: "INPUT.FOCUS", index: 0 });
        t.send({ type: "INPUT.CHANGE", index: 0, value: "g" });
        expect(onValueInvalid).toHaveBeenCalledWith({ value: "G", index: 0 });
        expect(api().valueAsString).toBe("");

        t.send({ type: "INPUT.CHANGE", index: 0, value: "a" });
        expect(api().value[0]).toBe("A");

        t.send({ type: "INPUT.PASTE", index: 0, value: "de-ad" });
        expect(api().value).toEqual(["D", "E", "A", "D"]);
        expect(api().complete).toBe(true);
        t.stop();
    });

    it("respects fieldset disabled and restores defaultValue on FORM.RESET", () => {
        const t = createTestService(pinInput.machine, {
            id: "pin-form",
            count: 4,
            defaultValue: ["1", "2", "", ""],
            autoFocus: true,
            autoSubmit: true,
        });
        const api = () => pinInput.createApi(t.service);

        expect(api().autoFocus).toBe(true);
        expect(api().autoSubmit).toBe(true);

        t.send({ type: "FIELDSET.DISABLED_CHANGE", disabled: true });
        expect(api().disabled).toBe(true);
        t.send({ type: "INPUT.FOCUS", index: 0 });
        expect(t.state()).toBe("idle");

        t.send({ type: "FIELDSET.DISABLED_CHANGE", disabled: false });
        expect(api().disabled).toBe(false);
        t.send({ type: "INPUT.FOCUS", index: 2 });
        t.send({ type: "INPUT.CHANGE", index: 2, value: "9" });
        expect(api().value).toEqual(["1", "2", "9", ""]);

        t.send({ type: "FORM.RESET" });
        expect(api().value).toEqual(["1", "2", "", ""]);
        t.stop();
    });
});
