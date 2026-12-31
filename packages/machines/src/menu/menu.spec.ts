import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import * as menu from "./index";

describe("menu machine (Slice 7 parity)", () => {
    it("supports controlled anchorPoint and onAnchorPointChange", () => {
        const onAnchorPointChange = vi.fn();
        const service = createService(menu.machine, {
            props: {
                id: "ctx-ctrl",
                anchorPoint: { x: 10, y: 20 },
                onAnchorPointChange,
            },
        });
        service.start();
        expect(menu.createApi(service).anchorPoint).toEqual({ x: 10, y: 20 });

        service.send({ type: "CONTEXT_MENU", point: { x: 100, y: 200 } });
        expect(onAnchorPointChange).toHaveBeenCalledWith({
            point: { x: 100, y: 200 },
        });
        // Controlled: stays at controlled prop until updated
        expect(menu.createApi(service).anchorPoint).toEqual({ x: 10, y: 20 });

        service.updateProps({
            id: "ctx-ctrl",
            anchorPoint: { x: 100, y: 200 },
            onAnchorPointChange,
        });
        expect(menu.createApi(service).anchorPoint).toEqual({ x: 100, y: 200 });

        service.send({ type: "CLOSE" });
        service.send({ type: "OPEN" });
        expect(onAnchorPointChange).toHaveBeenLastCalledWith({ point: null });
        service.stop();
    });

    it("supports multi-trigger triggerValue, defaultTriggerValue, onTriggerValueChange, and switching while open", () => {
        const onTriggerValueChange = vi.fn();
        const service = createService(menu.machine, {
            props: {
                id: "mt",
                defaultTriggerValue: "a",
                onTriggerValueChange,
            },
        });
        service.start();
        expect(menu.createApi(service).triggerValue).toBe("a");
        expect(menu.createApi(service).open).toBe(false);

        // Open via trigger "a"
        service.send({ type: "TOGGLE", value: "a" });
        expect(menu.createApi(service).open).toBe(true);
        expect(menu.createApi(service).triggerValue).toBe("a");

        // Toggle via different trigger "b" switches triggerValue without closing
        service.send({ type: "TOGGLE", value: "b" });
        expect(menu.createApi(service).open).toBe(true);
        expect(menu.createApi(service).triggerValue).toBe("b");
        expect(onTriggerValueChange).toHaveBeenCalledWith({ value: "b" });

        // Toggle via same trigger "b" closes the menu
        service.send({ type: "TOGGLE", value: "b" });
        expect(menu.createApi(service).open).toBe(false);

        // Direct setTriggerValue
        menu.createApi(service).setTriggerValue("c");
        expect(menu.createApi(service).triggerValue).toBe("c");
        expect(onTriggerValueChange).toHaveBeenLastCalledWith({ value: "c" });

        service.stop();
    });

    it("resolves function-form ids.trigger, ids.contextTrigger, and ids.arrow", () => {
        const service = createService(menu.machine, {
            props: {
                id: "custom",
                defaultTriggerValue: "row-1",
                ids: {
                    trigger: (v) => `trg-${v}`,
                    contextTrigger: (v) => `ctx-${v}`,
                    arrow: "custom-arrow",
                },
            },
        });
        service.start();

        const api = menu.createApi(service);
        expect(api.triggerId).toBe("trg-row-1");
        expect(api.contextTriggerId).toBe("ctx-row-1");
        expect(api.arrowId).toBe("custom-arrow");

        api.setTriggerValue("row-2");
        const api2 = menu.createApi(service);
        expect(api2.triggerId).toBe("trg-row-2");
        expect(api2.contextTriggerId).toBe("ctx-row-2");

        service.stop();
    });

    it("forwards SelectionDetails.modifiers to onSelect", () => {
        const onSelect = vi.fn();
        const service = createService(menu.machine, {
            props: { id: "mods", defaultOpen: true, onSelect },
        });
        service.start();

        const modifiers = {
            shiftKey: true,
            ctrlKey: false,
            metaKey: true,
            altKey: false,
        };
        service.send({ type: "ITEM.SELECT", value: "open-tab", modifiers });
        expect(onSelect).toHaveBeenCalledWith({
            value: "open-tab",
            modifiers,
        });
        service.stop();
    });

    it("exposes MenuItemState.id, api.reposition(), and api.addItemListener()", () => {
        const service = createService(menu.machine, {
            props: { id: "api-test", defaultOpen: true, closeOnSelect: false },
        });
        service.start();

        const api = menu.createApi(service);
        const itemState = api.getItemState({ value: "rename" });
        expect(itemState.id).toBe("menu:api-test:rename");
        expect(itemState.highlighted).toBe(false);
        expect(itemState.disabled).toBe(false);

        const optState = api.getOptionItemState({
            value: "wrap",
            type: "checkbox",
            checked: true,
        });
        expect(optState.id).toBe("menu:api-test:wrap");
        expect(optState.checked).toBe(true);

        const listener = vi.fn();
        const unsubscribe = api.addItemListener({
            id: itemState.id,
            onSelect: listener,
        });

        service.send({ type: "ITEM.SELECT", value: "rename" });
        expect(listener).toHaveBeenCalledTimes(1);

        unsubscribe();
        service.send({ type: "ITEM.SELECT", value: "rename" });
        expect(listener).toHaveBeenCalledTimes(1);

        api.reposition({ placement: "top-end" });
        expect(menu.createApi(service).currentPlacement).toBe("top-end");

        service.stop();
    });
});
