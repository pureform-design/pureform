// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import {
    getFormOf,
    isFieldsetDisabled,
    setNativeDefault,
    trackFieldsetDisabled,
    trackFormControl,
    trackFormReset,
} from "./form-control";

const cleanups: VoidFunction[] = [];
afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
    document.body.innerHTML = "";
});

const html = (markup: string) => {
    const host = document.createElement("div");
    host.innerHTML = markup;
    document.body.append(host);
    return host;
};

const $ = <E extends Element = HTMLInputElement>(selector: string) =>
    document.querySelector<E>(selector)!;

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("setNativeDefault", () => {
    it("sets what each native control resets to", () => {
        html(`
            <form>
                <input id="check" type="checkbox" name="check" checked>
                <input id="radio-a" type="radio" name="radio" value="a" checked>
                <input id="radio-b" type="radio" name="radio" value="b">
                <input id="text" name="text" value="current">
                <input id="range" type="range" name="range" value="10">
                <textarea id="area" name="area">current</textarea>
                <select id="select" name="select" multiple>
                    <option value="a" selected>A</option>
                    <option value="b">B</option>
                    <option value="c">C</option>
                </select>
            </form>
        `);
        setNativeDefault($("#check"), false);
        setNativeDefault($("#radio-a"), false);
        setNativeDefault($("#radio-b"), true);
        setNativeDefault($("#text"), "default");
        setNativeDefault($("#range"), 40);
        setNativeDefault($("#area"), "default");
        setNativeDefault($("#select"), ["b", "c"]);

        const form = $<HTMLFormElement>("form");
        form.reset();
        expect($("#check").checked).toBe(false);
        expect($("#radio-a").checked).toBe(false);
        expect($("#radio-b").checked).toBe(true);
        expect($("#text").value).toBe("default");
        expect($("#range").value).toBe("40");
        expect($<HTMLTextAreaElement>("#area").value).toBe("default");
        expect(
            [...$<HTMLSelectElement>("#select").selectedOptions].map(
                (o) => o.value,
            ),
        ).toEqual(["b", "c"]);
    });

    it("clears a value for null and undefined, and ignores other elements", () => {
        html(`<input id="text" value="x"><div id="div"></div>`);
        setNativeDefault($("#text"), undefined);
        expect($("#text").defaultValue).toBe("");
        setNativeDefault($("#div"), "x");
        setNativeDefault(null, "x");
        expect($("#div").outerHTML).toBe('<div id="div"></div>');
    });

    it("keeps what an unedited text control or select shows", () => {
        html(`
            <input id="text" value="current">
            <textarea id="area">current</textarea>
            <select id="select"><option value="a">A</option><option value="b">B</option></select>
            <select id="empty"><option value="a">A</option><option value="b">B</option></select>
        `);
        $<HTMLSelectElement>("#empty").selectedIndex = -1;
        setNativeDefault($("#text"), "default");
        setNativeDefault($("#area"), "default");
        setNativeDefault($("#select"), "b");
        setNativeDefault($("#empty"), "b");
        expect($("#text").value).toBe("current");
        expect($<HTMLTextAreaElement>("#area").value).toBe("current");
        expect($<HTMLSelectElement>("#select").value).toBe("a");
        expect($<HTMLSelectElement>("#empty").selectedIndex).toBe(-1);
        expect($("#text").defaultValue).toBe("default");
        expect($<HTMLTextAreaElement>("#area").defaultValue).toBe("default");
    });
});

describe("getFormOf", () => {
    it("follows a control's form attribute, else the closest form", () => {
        html(`
            <form id="outer"><div id="inside"></div></form>
            <input id="outside" form="outer">
            <div id="lost"></div>
        `);
        expect(getFormOf($("#outside"))?.id).toBe("outer");
        expect(getFormOf($("#inside"))?.id).toBe("outer");
        expect(getFormOf($("#lost"))).toBe(null);
    });
});

describe("trackFormReset", () => {
    it("runs before the browser's reset, then after it", async () => {
        html(`<form><input id="text" value="start"></form>`);
        const input = $("#text");
        input.value = "typed";
        const seen: string[] = [];
        cleanups.push(
            trackFormReset(input, {
                onBeforeReset: () => seen.push(`before:${input.value}`),
                onReset: () => seen.push(`after:${input.value}`),
            }),
        );
        $<HTMLFormElement>("form").reset();
        await settle();
        expect(seen).toEqual(["before:typed", "after:start"]);
    });

    it("skips a reset a listener prevents", async () => {
        html(`<form><input id="text"></form>`);
        const onReset = vi.fn<() => void>();
        cleanups.push(trackFormReset($("#text"), { onReset }));
        $("form").addEventListener("reset", (e) => e.preventDefault());
        $<HTMLFormElement>("form").reset();
        await settle();
        expect(onReset).not.toHaveBeenCalled();
    });

    it("stops when cleaned up, including a pending reset", async () => {
        html(`<form><input id="text"></form>`);
        const onReset = vi.fn<() => void>();
        const stop = trackFormReset($("#text"), { onReset });
        $<HTMLFormElement>("form").reset();
        stop();
        $<HTMLFormElement>("form").reset();
        await settle();
        expect(onReset).not.toHaveBeenCalled();
    });
});

describe("isFieldsetDisabled & trackFieldsetDisabled", () => {
    it("handles nested fieldsets and first legend exemption", () => {
        html(
            `<fieldset disabled><fieldset><input id="nested"></fieldset></fieldset>`,
        );
        expect(isFieldsetDisabled($("#nested"))).toBe(true);
        document.body.innerHTML = "";
        html(
            `<fieldset disabled><legend><input id="in-first"></legend><legend><input id="in-second"></legend></fieldset>`,
        );
        expect(isFieldsetDisabled($("#in-first"))).toBe(false);
        expect(isFieldsetDisabled($("#in-second"))).toBe(true);
        expect(isFieldsetDisabled(null)).toBe(false);
    });

    it("reports at the start and on every change", async () => {
        html(
            `<fieldset id="outer"><fieldset id="inner"><input id="probe"></fieldset></fieldset>`,
        );
        const changes: boolean[] = [];
        cleanups.push(
            trackFieldsetDisabled($("#probe"), (d) => changes.push(d)),
        );
        $<HTMLFieldSetElement>("#outer").disabled = true;
        await settle();
        $<HTMLFieldSetElement>("#inner").disabled = true;
        await settle();
        $<HTMLFieldSetElement>("#outer").disabled = false;
        await settle();
        $<HTMLFieldSetElement>("#inner").disabled = false;
        await settle();
        expect(changes).toEqual([false, true, false]);
    });
});

describe("trackFormControl", () => {
    it("tracks both fieldset disabled and form reset", async () => {
        html(`<form><fieldset><input id="probe"></fieldset></form>`);
        const onFieldsetDisabledChange = vi.fn<(disabled: boolean) => void>();
        const onFormReset = vi.fn<() => void>();
        cleanups.push(
            trackFormControl($("#probe"), {
                onFieldsetDisabledChange,
                onFormReset,
            }),
        );
        $<HTMLFieldSetElement>("fieldset").disabled = true;
        $<HTMLFormElement>("form").reset();
        await settle();
        expect(onFieldsetDisabledChange.mock.calls).toEqual([[false], [true]]);
        expect(onFormReset).toHaveBeenCalledOnce();
    });

    it("preserves a pending reset callback when a detached form connects before the microtask", async () => {
        const form = document.createElement("form");
        const input = document.createElement("input");
        form.append(input);
        const onFormReset = vi.fn<() => void>();
        cleanups.push(trackFormControl(input, { onFormReset }));

        form.reset();
        document.body.append(form);
        await settle();

        expect(onFormReset).toHaveBeenCalledOnce();
    });

    it("cancels a pending reset callback on explicit disposal after reattachment", async () => {
        const form = document.createElement("form");
        const input = document.createElement("input");
        form.append(input);
        const onFormReset = vi.fn<() => void>();
        const stop = trackFormControl(input, { onFormReset });

        form.reset();
        document.body.append(form);
        await Promise.resolve();
        stop();
        await settle();

        expect(onFormReset).not.toHaveBeenCalled();
    });

    it("suppresses unchanged fieldset notifications on reattachment", async () => {
        const input = document.createElement("input");
        const onFieldsetDisabledChange = vi.fn<(disabled: boolean) => void>();
        cleanups.push(trackFormControl(input, { onFieldsetDisabledChange }));

        document.body.append(input);
        await settle();

        expect(onFieldsetDisabledChange.mock.calls).toEqual([[false]]);
    });

    it("reports fieldset disabled when a disconnected input is inserted into a disabled fieldset", async () => {
        const fieldset = document.createElement("fieldset");
        fieldset.disabled = true;
        document.body.append(fieldset);

        const input = document.createElement("input");
        const onFieldsetDisabledChange = vi.fn<(disabled: boolean) => void>();
        cleanups.push(trackFormControl(input, { onFieldsetDisabledChange }));

        fieldset.append(input);
        await settle();
        fieldset.disabled = false;
        await settle();

        expect(onFieldsetDisabledChange.mock.calls).toEqual([
            [false],
            [true],
            [false],
        ]);
    });
});
