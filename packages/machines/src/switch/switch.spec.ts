import { createInteractionSource } from "@pureform/binding-core/interaction";
import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import { createApi, machine } from "./index";

describe("switch machine", () => {
    it("toggles checked state and notifies onCheckedChange", () => {
        const onCheckedChange = vi.fn();
        const service = createService(machine, {
            props: {
                id: "sw",
                defaultChecked: false,
                onCheckedChange,
            },
        });
        service.start();

        expect(createApi(service).checked).toBe(false);
        createApi(service).toggleChecked();
        expect(createApi(service).checked).toBe(true);
        expect(onCheckedChange).toHaveBeenLastCalledWith({ checked: true });

        createApi(service).setChecked(false);
        expect(createApi(service).checked).toBe(false);
        expect(onCheckedChange).toHaveBeenLastCalledWith({ checked: false });

        service.stop();
    });

    it("blocks user toggles when disabled or readOnly, but accepts trusted reset", () => {
        const service = createService(machine, {
            props: {
                id: "sw",
                defaultChecked: true,
                readOnly: true,
            },
        });
        service.start();

        createApi(service).toggleChecked();
        expect(createApi(service).checked).toBe(true);

        createApi(service).setChecked(false, true);
        expect(createApi(service).checked).toBe(false);

        service.stop();
    });

    it("emits press/hover/focus to interactionSource and cancels on disable", () => {
        const source = createInteractionSource();
        const service = createService(machine, {
            props: {
                id: "sw",
                interactionSource: source,
            },
        });
        service.start();

        createApi(service).hoverEnter();
        expect(createApi(service).hovered).toBe(true);
        createApi(service).pressStart("pointer", "center", "mouse");
        expect(createApi(service).pressed).toBe(true);

        service.updateProps({
            id: "sw",
            interactionSource: source,
            disabled: true,
        });
        expect(createApi(service).pressed).toBe(false);
        expect(createApi(service).hovered).toBe(false);

        service.stop();
    });

    it("matches press release source and restores press state after stop and restart", () => {
        const source = createInteractionSource();
        let releaseGlobal: (() => void) | undefined;
        const service = createService(machine, {
            props: {
                id: "sw",
                interactionSource: source,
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

        createApi(service).pressStart("pointer", "center", "mouse");
        expect(createApi(service).pressed).toBe(true);

        createApi(service).pressEnd(undefined, "keyboard");
        expect(createApi(service).pressed).toBe(true);

        releaseGlobal?.();
        expect(createApi(service).pressed).toBe(false);

        createApi(service).pressStart("keyboard", "center", "keyboard");
        expect(createApi(service).pressed).toBe(true);
        service.stop();
        service.start();

        createApi(service).pressStart("pointer", "center", "mouse");
        expect(createApi(service).pressed).toBe(true);

        service.stop();
    });

    it("accepts label and numeric value props", () => {
        const service = createService(machine, {
            props: {
                id: "sw-num",
                label: "Enable alerts",
                value: 1,
            },
        });
        service.start();
        expect(service.prop("label")).toBe("Enable alerts");
        expect(service.prop("value")).toBe(1);
        service.stop();
    });
});
