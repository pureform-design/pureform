import { afterEach, describe, expect, it } from "vitest";

import * as colorPicker from "./color-picker";
import { run, settle } from "./testing/vanilla";

afterEach(() => {
    document.body.innerHTML = "";
});

describe("withFieldsetRule on Zag machines", () => {
    const mountColorPicker = (markup: string) => {
        document.body.innerHTML = markup;
        const root = document.querySelector<HTMLDivElement>("[data-root]")!;
        const hidden =
            document.querySelector<HTMLInputElement>("[data-hidden]")!;
        return run(
            colorPicker.machine,
            colorPicker.connect,
            { id: "bg", defaultValue: colorPicker.parse("#ff0000") },
            (api, spread) => {
                spread(root, api.getRootProps());
                spread(hidden, api.getHiddenInputProps());
            },
        );
    };

    it("is disabled inside a disabled fieldset", async () => {
        const control = mountColorPicker(
            `<fieldset disabled><div data-root id="color-picker:bg"><input data-hidden id="color-picker:bg:hidden-input" /></div></fieldset>`,
        );
        await settle();
        expect(control.service.computed("disabled")).toBe(true);
        control.stop();
    });

    it("stays enabled in the first legend of a disabled fieldset, which Zag's own misses", async () => {
        const control = mountColorPicker(
            `<fieldset disabled><legend><div data-root id="color-picker:bg"><input data-hidden id="color-picker:bg:hidden-input" /></div></legend></fieldset>`,
        );
        await settle();
        expect(control.service.computed("disabled")).toBe(false);
        control.stop();
    });

    it("leaves a form reset to the binding", async () => {
        const control = mountColorPicker(
            `<form><fieldset><div data-root id="color-picker:bg"><input data-hidden id="color-picker:bg:hidden-input" /></div></fieldset></form>`,
        );
        control.api().setValue("#00ff00");
        await settle();
        document.querySelector("form")!.reset();
        await settle();
        expect(control.api().valueAsString).toBe("rgba(0, 255, 0, 1)");
        document.querySelector("fieldset")!.disabled = true;
        await settle();
        expect(control.service.computed("disabled")).toBe(true);
        control.stop();
    });
});
