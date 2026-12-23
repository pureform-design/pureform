import { afterEach, describe, expect, it } from "vitest";

import * as ratingGroup from "./rating-group";
import { run, settle } from "./testing/vanilla";

afterEach(() => {
    document.body.innerHTML = "";
});

describe("withFieldsetRule on Zag machines", () => {
    const mountRating = (markup: string) => {
        document.body.innerHTML = markup;
        const input = document.querySelector<HTMLInputElement>("input")!;
        return run(
            ratingGroup.machine,
            ratingGroup.connect,
            { id: "stars", count: 5, defaultValue: 3 },
            (api, spread) => spread(input, api.getHiddenInputProps()),
        );
    };

    it("is disabled inside a disabled fieldset", async () => {
        const control = mountRating(
            `<fieldset disabled><input id="rating-group:stars:input"></fieldset>`,
        );
        await settle();
        expect(control.service.computed("isDisabled")).toBe(true);
        control.stop();
    });

    it("stays enabled in the first legend of a disabled fieldset, which Zag's own misses", async () => {
        const control = mountRating(
            `<fieldset disabled><legend><input id="rating-group:stars:input"></legend></fieldset>`,
        );
        await settle();
        expect(control.service.computed("isDisabled")).toBe(false);
        control.stop();
    });

    it("leaves a form reset to the binding", async () => {
        const control = mountRating(
            `<form><fieldset><input id="rating-group:stars:input"></fieldset></form>`,
        );
        control.api().setValue(4);
        await settle();
        document.querySelector("form")!.reset();
        await settle();
        expect(control.api().value).toBe(4);
        document.querySelector("fieldset")!.disabled = true;
        await settle();
        expect(control.service.computed("isDisabled")).toBe(true);
        control.stop();
    });
});
