import { createInteractionSource } from "@pureform/binding-core/interaction";
import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import { createApi, machine } from "./index";

describe("radio-group machine", () => {
    it("selects values, fires onValueChange, and respects readOnly/disabled", () => {
        const onValueChange = vi.fn();
        const service = createService(machine, {
            props: {
                id: "rg",
                defaultValue: "a",
                onValueChange,
            },
        });
        service.start();

        expect(createApi(service).value).toBe("a");
        expect(createApi(service).getItemState({ value: "a" }).checked).toBe(
            true,
        );
        expect(createApi(service).getItemState({ value: "b" }).checked).toBe(
            false,
        );

        createApi(service).setValue("b");
        expect(createApi(service).value).toBe("b");
        expect(onValueChange).toHaveBeenLastCalledWith({ value: "b" });

        service.updateProps({
            id: "rg",
            readOnly: true,
            onValueChange,
        });
        createApi(service).setValue("a");
        expect(createApi(service).value).toBe("b");

        // Trusted form reset still succeeds
        createApi(service).setValue("a", true);
        expect(createApi(service).value).toBe("a");

        service.stop();
    });

    it("emits per-item interactions and clears active on global pointer release", () => {
        const sourceA = createInteractionSource();
        let releaseGlobal: (() => void) | undefined;
        const service = createService(machine, {
            props: {
                id: "rg",
                itemInteractionSource: (v) => (v === "a" ? sourceA : undefined),
            },
            host: {
                pointerCapture: {
                    capture: () => () => {},
                    trackGlobalRelease(onEnd) {
                        releaseGlobal = onEnd;
                        return () => {
                            releaseGlobal = undefined;
                        };
                    },
                },
            },
        });
        service.start();

        createApi(service).itemPressStart("a", "pointer", "center", "mouse");
        expect(createApi(service).getItemState({ value: "a" }).active).toBe(
            true,
        );
        expect(sourceA.state.pressed).toBe(true);

        releaseGlobal?.();
        expect(createApi(service).getItemState({ value: "a" }).active).toBe(
            false,
        );
        expect(sourceA.state.pressed).toBe(false);

        createApi(service).itemPressStart("a", "pointer", "center", "mouse");
        expect(sourceA.state.pressed).toBe(true);
        createApi(service).itemDisable("a");
        expect(createApi(service).getItemState({ value: "a" }).active).toBe(
            false,
        );
        expect(sourceA.state.pressed).toBe(false);

        service.stop();
    });

    it("ignores mismatched release sources, forwards press target, and recovers after restart", () => {
        const sourceA = createInteractionSource();
        const pressedTarget = { node: "item-a" };
        let releaseGlobal: (() => void) | undefined;
        const trackGlobalRelease = vi.fn((onEnd: () => void) => {
            releaseGlobal = onEnd;
            return () => {
                releaseGlobal = undefined;
            };
        });
        const service = createService(machine, {
            props: {
                id: "rg",
                itemInteractionSource: (v) => (v === "a" ? sourceA : undefined),
            },
            host: {
                pointerCapture: {
                    capture: () => () => {},
                    trackGlobalRelease,
                },
            },
        });
        service.start();

        createApi(service).itemPressStart(
            "a",
            "pointer",
            "center",
            "mouse",
            false,
            pressedTarget,
        );
        expect(trackGlobalRelease).toHaveBeenCalledWith(
            expect.any(Function),
            expect.any(Function),
            pressedTarget,
        );

        createApi(service).itemPressEnd("a", pressedTarget, "keyboard");
        expect(createApi(service).getItemState({ value: "a" }).active).toBe(
            true,
        );
        expect(sourceA.state.pressed).toBe(true);

        releaseGlobal?.();
        expect(createApi(service).getItemState({ value: "a" }).active).toBe(
            false,
        );

        createApi(service).itemPressStart(
            "a",
            "keyboard",
            "center",
            "keyboard",
        );
        expect(sourceA.state.pressed).toBe(true);
        service.stop();
        service.start();

        createApi(service).itemPressStart("a", "pointer", "center", "mouse");
        expect(createApi(service).getItemState({ value: "a" }).active).toBe(
            true,
        );
        expect(sourceA.state.pressed).toBe(true);

        service.stop();
    });

    it("supports focus() and custom label/indicator ids", () => {
        const service = createService(machine, {
            props: {
                id: "rg-focus",
                defaultValue: "b",
                ids: {
                    label: "custom-rg-label",
                    indicator: "custom-rg-indicator",
                },
            },
        });
        service.start();

        createApi(service).focus();
        expect(createApi(service).getItemState({ value: "b" }).focused).toBe(
            true,
        );
        expect(service.prop("ids")?.label).toBe("custom-rg-label");
        expect(service.prop("ids")?.indicator).toBe("custom-rg-indicator");

        service.stop();
    });
});
