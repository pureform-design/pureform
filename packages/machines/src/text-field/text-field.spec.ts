import { createService } from "@pureform/fsm-core";
import { createFakeHost } from "@pureform/fsm-host/testing";
import { describe, expect, it, vi } from "vitest";

import * as textField from ".";

function start(props: textField.Props = {}) {
    const host = createFakeHost();
    const service = createService(textField.machine, {
        props: { id: "tf", ...props },
        host: { formControl: host.formControl, focus: host.focus },
    });
    service.start();
    const api = () => textField.createApi(service);
    return {
        service,
        host,
        api,
        update(next: textField.Props) {
            service.updateProps({ id: "tf", ...next });
        },
        stop() {
            service.stop();
        },
    };
}

describe("text-field machine (platform-agnostic FSM)", () => {
    it("tracks uncontrolled value, filled state, and onValueChange", () => {
        const onValueChange = vi.fn();
        const { api, stop } = start({ defaultValue: "", onValueChange });
        expect(api().value).toBe("");
        expect(api().filled).toBe(false);
        api().setValue("hello");
        expect(api().value).toBe("hello");
        expect(api().filled).toBe(true);
        expect(onValueChange).toHaveBeenCalledExactlyOnceWith({
            value: "hello",
        });
        stop();
    });

    it("follows controlled value without mutating until prop updates", () => {
        const onValueChange = vi.fn();
        const { api, update, stop } = start({ value: "a", onValueChange });
        api().setValue("ab");
        expect(onValueChange).toHaveBeenCalledExactlyOnceWith({ value: "ab" });
        expect(api().value).toBe("a");
        update({ value: "ab", onValueChange });
        expect(api().value).toBe("ab");
        stop();
    });

    it("tracks focus and clears focus when disabled", () => {
        const { service, api, update, stop } = start();
        service.send({ type: "FOCUS" });
        expect(api().focused).toBe(true);
        update({ disabled: true });
        expect(api().disabled).toBe(true);
        expect(api().focused).toBe(false);
        stop();
    });

    it("respects fieldset disabled via formControl host", () => {
        const { host, api, stop } = start();
        host.formControl.setFieldsetDisabled(true, "input");
        expect(api().disabled).toBe(true);
        host.formControl.setFieldsetDisabled(false, "input");
        expect(api().disabled).toBe(false);
        stop();
    });

    it("computes counterText, overflow, errorText, and native validation after interaction", () => {
        const { api, stop } = start({
            defaultValue: "abc",
            counterMax: 4,
            validate: "native",
        });
        expect(api().counterText).toBe("3 / 4");
        expect(api().overflow).toBe(false);
        expect(api().invalid).toBe(false);

        api().syncValidity("Please fill out this field.");
        expect(api().errorText).toBeUndefined();
        api().commit();
        expect(api().errorText).toBe("Please fill out this field.");
        expect(api().invalid).toBe(true);

        api().reset("");
        expect(api().value).toBe("");
        expect(api().errorText).toBeUndefined();

        api().setValue("12345");
        expect(api().counterText).toBe("5 / 4");
        expect(api().overflow).toBe(true);
        expect(api().invalid).toBe(true);
        stop();
    });

    it("toggles password reveal state", () => {
        const onVisibilityChange = vi.fn();
        const { api, stop } = start({
            secure: true,
            defaultVisible: true,
            onVisibilityChange,
        });
        expect(api().revealed).toBe(true);
        expect(api().visible).toBe(true);
        api().toggleVisible();
        expect(api().visible).toBe(false);
        expect(onVisibilityChange).toHaveBeenCalledExactlyOnceWith({
            visible: false,
        });
        api().setRevealed(true);
        expect(api().revealed).toBe(true);
        expect(onVisibilityChange).toHaveBeenLastCalledWith({ visible: true });
        stop();
    });

    it("supports controlled visible and maskedForMount", () => {
        const onVisibilityChange = vi.fn();
        const controlled = start({
            secure: true,
            visible: false,
            onVisibilityChange,
        });
        controlled.api().toggleVisible();
        expect(onVisibilityChange).toHaveBeenCalledExactlyOnceWith({
            visible: true,
        });
        expect(controlled.api().visible).toBe(false);
        controlled.update({
            secure: true,
            visible: true,
            onVisibilityChange,
        });
        expect(controlled.api().visible).toBe(true);
        controlled.stop();

        const masked = start({
            secure: true,
            defaultVisible: true,
            maskedForMount: true,
        });
        expect(masked.api().visible).toBe(false);
        masked.api().toggleVisible();
        expect(masked.api().visible).toBe(true);
        masked.service.stop();
        masked.service.start();
        expect(masked.api().visible).toBe(false);
        masked.stop();
    });
});
