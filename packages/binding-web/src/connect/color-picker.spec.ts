import { createService } from "@pureform/fsm-core";
import {
    machine as colorPickerMachine,
    parse,
} from "@pureform/machines/color-picker";
import { afterEach, describe, expect, it, vi } from "vitest";

import { connectColorPickerWeb } from "./color-picker";

const identity = <T extends Record<string, unknown>>(props: T): T => props;

const cleanups: (() => void)[] = [];

afterEach(() => {
    while (cleanups.length > 0) {
        cleanups.pop()!();
    }
    document.body.innerHTML = "";
});

describe("connectColorPickerWeb", () => {
    it("wires popover trigger, positioner, overlay dismiss, and closeOnSelect", () => {
        const onPointerDownOutside = vi.fn();
        const onRequestDismiss = vi.fn();
        const persistent = document.createElement("button");
        document.body.appendChild(persistent);

        const service = createService(colorPickerMachine, {
            props: {
                id: "cp-pop",
                inline: false,
                closeOnSelect: true,
                defaultValue: parse("#ff0000"),
                onPointerDownOutside,
                onRequestDismiss,
                persistentElements: [() => persistent],
            },
        });
        service.start();
        cleanups.push(() => service.stop());

        const trigger = document.createElement("button");
        const positioner = document.createElement("div");
        const content = document.createElement("div");
        positioner.appendChild(content);
        document.body.append(trigger, positioner);

        const api0 = connectColorPickerWeb(service, identity);
        expect(api0.open).toBe(false);
        expect(api0.getPositionerProps().hidden).toBe(true);
        expect(api0.getContentProps().hidden).toBe(true);

        const triggerProps = api0.getTriggerProps();
        (triggerProps.ref as (el: HTMLElement | null) => void)(trigger);
        (api0.getPositionerProps().ref as (el: HTMLElement | null) => void)(
            positioner,
        );
        (api0.getContentProps().ref as (el: HTMLElement | null) => void)(
            content,
        );

        // Open via trigger click
        (triggerProps.onClick as () => void)();
        const apiOpen = connectColorPickerWeb(service, identity);
        expect(apiOpen.open).toBe(true);
        expect(apiOpen.getTriggerProps()["aria-expanded"]).toBe("true");
        expect(apiOpen.getPositionerProps().hidden).toBe(false);
        expect(apiOpen.getContentProps().hidden).toBe(false);

        // Persistent element click does not dismiss
        persistent.dispatchEvent(
            new PointerEvent("pointerdown", { bubbles: true }),
        );
        expect(connectColorPickerWeb(service, identity).open).toBe(true);
        expect(onPointerDownOutside).not.toHaveBeenCalled();

        // Outside pointerdown dismisses and invokes handlers
        const outside = document.createElement("div");
        document.body.appendChild(outside);
        outside.dispatchEvent(
            new PointerEvent("pointerdown", { bubbles: true }),
        );
        expect(onPointerDownOutside).toHaveBeenCalledTimes(1);
        expect(onRequestDismiss).toHaveBeenCalledTimes(1);
        expect(connectColorPickerWeb(service, identity).open).toBe(false);

        // Re-open and select swatch -> closes because closeOnSelect is true
        connectColorPickerWeb(service, identity).setOpen(true);
        expect(connectColorPickerWeb(service, identity).open).toBe(true);
        const swatchProps = connectColorPickerWeb(
            service,
            identity,
        ).getSwatchTriggerProps({ value: "#00ff00" });
        (swatchProps.onClick as () => void)();
        const afterSwatch = connectColorPickerWeb(service, identity);
        expect(afterSwatch.value.toString("hex")).toBe("#00ff00");
        expect(afterSwatch.open).toBe(false);
    });

    it("parses and commits hex, css, and numeric channel inputs", () => {
        const onValueChangeEnd = vi.fn();
        const service = createService(colorPickerMachine, {
            props: {
                id: "cp-inputs",
                defaultValue: parse("#ff0000"),
                onValueChangeEnd,
            },
        });
        service.start();
        cleanups.push(() => service.stop());

        const api = connectColorPickerWeb(service, identity);
        const hexProps = api.getChannelInputProps({ channel: "hex" });
        expect(hexProps.defaultValue).toBe("#ff0000");

        const hexInput = document.createElement("input");
        hexInput.value = "00ff00";
        (hexProps.onBlur as (e: unknown) => void)({ currentTarget: hexInput });
        expect(
            connectColorPickerWeb(service, identity).value.toString("hex"),
        ).toBe("#00ff00");
        expect(onValueChangeEnd).toHaveBeenCalledTimes(1);

        const cssProps = connectColorPickerWeb(
            service,
            identity,
        ).getChannelInputProps({ channel: "css" });
        const cssInput = document.createElement("input");
        cssInput.value = "rgba(0, 0, 255, 0.5)";
        (cssProps.onKeyDown as (e: unknown) => void)({
            key: "Enter",
            currentTarget: cssInput,
        });
        const afterCss = connectColorPickerWeb(service, identity);
        expect(afterCss.value.toString("hex")).toBe("#0000ff");
        expect(afterCss.alpha).toBeCloseTo(0.5, 2);

        const alphaProps = afterCss.getChannelInputProps({ channel: "alpha" });
        const alphaInput = document.createElement("input");
        alphaInput.value = "80%";
        (alphaProps.onBlur as (e: unknown) => void)({
            currentTarget: alphaInput,
        });
        expect(connectColorPickerWeb(service, identity).alpha).toBeCloseTo(
            0.8,
            2,
        );
    });

    it("supports format select, format trigger cycling, value text, slider labels, and swatch indicators", () => {
        const service = createService(colorPickerMachine, {
            props: {
                id: "cp-format",
                defaultFormat: "rgba",
                defaultValue: parse("#6750a4"),
            },
        });
        service.start();
        cleanups.push(() => service.stop());

        const api0 = connectColorPickerWeb(service, identity);
        expect(api0.getValueTextProps()["data-part"]).toBe("value-text");
        expect(
            api0.getChannelSliderLabelProps({ channel: "hue" })["data-part"],
        ).toBe("channel-slider-label");
        expect(
            api0.getChannelSliderValueTextProps({ channel: "hue" })[
                "data-part"
            ],
        ).toBe("channel-slider-value-text");
        expect(api0.getSwatchIndicatorProps({ value: "#6750a4" }).hidden).toBe(
            false,
        );
        expect(api0.getSwatchIndicatorProps({ value: "#000000" }).hidden).toBe(
            true,
        );

        // Format trigger cycles rgba -> hsla -> hsba -> rgba
        (api0.getFormatTriggerProps().onClick as () => void)();
        expect(connectColorPickerWeb(service, identity).format).toBe("hsla");
        (
            connectColorPickerWeb(service, identity).getFormatTriggerProps()
                .onClick as () => void
        )();
        expect(connectColorPickerWeb(service, identity).format).toBe("hsba");

        // Format select sets explicit format
        const selectEl = document.createElement("select");
        const opt = document.createElement("option");
        opt.value = "rgba";
        selectEl.appendChild(opt);
        selectEl.value = "rgba";
        (
            connectColorPickerWeb(service, identity).getFormatSelectProps()
                .onChange as (e: unknown) => void
        )({ currentTarget: selectEl });
        expect(connectColorPickerWeb(service, identity).format).toBe("rgba");
    });
});
