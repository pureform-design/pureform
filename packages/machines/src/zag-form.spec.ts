import { afterEach, describe, expect, it } from "vitest";

import * as slider from "./slider";
import { run, settle } from "./testing/vanilla";

afterEach(() => {
    document.body.innerHTML = "";
});

describe("withFieldsetRule on Zag machines", () => {
    const mountSlider = (markup: string) => {
        document.body.innerHTML = markup;
        const root = document.querySelector<HTMLDivElement>("[data-root]")!;
        return run(
            slider.machine,
            slider.connect,
            { id: "vol", defaultValue: [30] },
            (api, spread) => spread(root, api.getRootProps()),
        );
    };

    it("is disabled inside a disabled fieldset", async () => {
        const control = mountSlider(
            `<fieldset disabled><div data-root id="slider:vol"></div></fieldset>`,
        );
        await settle();
        expect(control.service.computed("isDisabled")).toBe(true);
        control.stop();
    });

    it("stays enabled in the first legend of a disabled fieldset, which Zag's own misses", async () => {
        const control = mountSlider(
            `<fieldset disabled><legend><div data-root id="slider:vol"></div></legend></fieldset>`,
        );
        await settle();
        expect(control.service.computed("isDisabled")).toBe(false);
        control.stop();
    });

    it("leaves a form reset to the binding", async () => {
        const control = mountSlider(
            `<form><fieldset><div data-root id="slider:vol"></div></fieldset></form>`,
        );
        control.api().setValue([40]);
        await settle();
        document.querySelector("form")!.reset();
        await settle();
        expect(control.api().value).toEqual([40]);
        document.querySelector("fieldset")!.disabled = true;
        await settle();
        expect(control.service.computed("isDisabled")).toBe(true);
        control.stop();
    });
});
