// Pure headless unit tests for the checkbox state machine (zero DOM, zero Zag).

import { createInteractionSource } from "@pureform/binding-core/interaction";
import { createTestMachine, type FakePorts } from "@pureform/fsm-core/testing";
import { describe, expect, it, vi } from "vitest";

import * as checkbox from ".";

function setup(
    initialProps: Partial<checkbox.Props> = {},
    customPorts?: Partial<FakePorts>,
) {
    let currentProps = { ...initialProps };
    const { service, ports, parts } = createTestMachine(
        checkbox.machine,
        currentProps,
        customPorts,
    );
    return {
        service,
        ports,
        parts,
        get state() {
            return service.state.get();
        },
        send: service.send,
        setProps(next: Partial<checkbox.Props>) {
            currentProps = { ...currentProps, ...next };
            service.updateProps(currentProps);
        },
        stop: () => service.stop(),
    };
}

describe("checkbox machine (headless)", () => {
    it("initializes unchecked by default", () => {
        const harness = setup({ id: "terms" });
        const api = checkbox.createApi(harness.service);
        expect(harness.state).toBe("idle");
        expect(api.checked).toBe(false);
        expect(api.indeterminate).toBe(false);
        expect(api.checkedState).toBe(false);
        expect(api.disabled).toBe(false);
        expect(api.readOnly).toBe(false);
        expect(api.pressed).toBe(false);
        harness.stop();
    });

    it("toggles uncontrolled checked state and notifies onCheckedChange", () => {
        const onCheckedChange = vi.fn();
        const harness = setup({ id: "terms", onCheckedChange });

        checkbox.createApi(harness.service).toggleChecked();
        expect(checkbox.createApi(harness.service).checked).toBe(true);
        expect(onCheckedChange).toHaveBeenCalledExactlyOnceWith({
            checked: true,
        });

        checkbox.createApi(harness.service).toggleChecked();
        expect(checkbox.createApi(harness.service).checked).toBe(false);
        expect(onCheckedChange).toHaveBeenLastCalledWith({ checked: false });
        harness.stop();
    });

    it("transitions from indeterminate to checked on toggle", () => {
        const onCheckedChange = vi.fn();
        const harness = setup({
            id: "all",
            defaultChecked: "indeterminate",
            onCheckedChange,
        });
        expect(checkbox.createApi(harness.service).indeterminate).toBe(true);
        expect(checkbox.createApi(harness.service).checked).toBe(false);

        checkbox.createApi(harness.service).toggleChecked();
        const api = checkbox.createApi(harness.service);
        expect(api.indeterminate).toBe(false);
        expect(api.checked).toBe(true);
        expect(onCheckedChange).toHaveBeenCalledExactlyOnceWith({
            checked: true,
        });
        harness.stop();
    });

    it("requests changes without mutating when controlled", () => {
        const onCheckedChange = vi.fn();
        const harness = setup({
            id: "terms",
            checked: false,
            onCheckedChange,
        });

        checkbox.createApi(harness.service).toggleChecked();
        expect(onCheckedChange).toHaveBeenCalledExactlyOnceWith({
            checked: true,
        });
        expect(checkbox.createApi(harness.service).checked).toBe(false);

        harness.setProps({ checked: true });
        expect(checkbox.createApi(harness.service).checked).toBe(true);
        expect(onCheckedChange).toHaveBeenCalledTimes(1);
        harness.stop();
    });

    it("ignores toggles when disabled or readOnly, but allows trusted reset", () => {
        const onCheckedChange = vi.fn();
        const harness = setup({
            id: "terms",
            readOnly: true,
            defaultChecked: true,
            onCheckedChange,
        });

        checkbox.createApi(harness.service).toggleChecked();
        expect(checkbox.createApi(harness.service).checked).toBe(true);
        expect(onCheckedChange).not.toHaveBeenCalled();

        // Form reset sends trusted CHECKED.SET
        checkbox.createApi(harness.service).setChecked(false, true);
        expect(checkbox.createApi(harness.service).checked).toBe(false);
        harness.stop();
    });

    it("tracks fieldsetDisabled through the formControl port", () => {
        const harness = setup({ id: "terms" });
        harness.ports.formControl.setFieldsetDisabled(true);
        expect(checkbox.createApi(harness.service).disabled).toBe(true);

        checkbox.createApi(harness.service).toggleChecked();
        expect(checkbox.createApi(harness.service).checked).toBe(false);

        harness.ports.formControl.setFieldsetDisabled(false);
        expect(checkbox.createApi(harness.service).disabled).toBe(false);
        harness.stop();
    });

    it("tracks press, hover, and focus through a shared InteractionSource", () => {
        const source = createInteractionSource();
        const harness = setup({ id: "terms", interactionSource: source });

        harness.send({ type: "FOCUS", visible: true });
        expect(checkbox.createApi(harness.service).focused).toBe(true);
        expect(checkbox.createApi(harness.service).focusVisible).toBe(true);

        harness.send({
            type: "PRESS.START",
            source: "keyboard",
            origin: "center",
            pointer: "keyboard",
        });
        expect(harness.state).toBe("pressed");
        expect(checkbox.createApi(harness.service).pressed).toBe(true);
        expect(source.state.pressed).toBe(true);

        harness.send({ type: "PRESS.END" });
        expect(harness.state).toBe("idle");
        expect(checkbox.createApi(harness.service).pressed).toBe(false);

        harness.stop();
    });
});
