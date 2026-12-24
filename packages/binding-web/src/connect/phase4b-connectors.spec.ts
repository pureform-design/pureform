import { createInteractionSource } from "@pureform/binding-core/interaction";
import { createTestMachine } from "@pureform/fsm-core/testing";
import * as combobox from "@pureform/machines/combobox";
import * as menu from "@pureform/machines/menu";
import { describe, expect, it, vi } from "vitest";

import { connectComboboxWeb } from "./combobox";
import { connectMenuWeb } from "./menu";

function pointerDownEvent(el: HTMLElement): PointerEvent {
    const event = new PointerEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        button: 0,
        pointerType: "mouse",
    });
    Object.defineProperty(event, "currentTarget", { value: el });
    return event;
}

describe("Phase 4b connectors (menu & combobox)", () => {
    it("connectMenuWeb cancels in-progress item pointer press on close", () => {
        const events: string[] = [];
        const source = createInteractionSource();
        source.subscribe((e) => events.push(e.type));

        const tm = createTestMachine(menu.machine, {
            id: "m-press",
            defaultOpen: true,
            itemInteractionSource: (v) => (v === "copy" ? source : undefined),
        });
        const content = document.createElement("div");
        document.body.appendChild(content);

        const api = connectMenuWeb(tm.service);
        const contentProps = api.getContentProps();
        (contentProps.ref as (el: HTMLElement | null) => void)(content);

        const itemEl = document.createElement("div");
        const itemProps = api.getItemProps({ value: "copy" });
        (itemProps.onPointerDown as (e: PointerEvent) => void)(
            pointerDownEvent(itemEl),
        );
        expect(events).toContain("press");

        api.setOpen(false);
        expect(events).toContain("cancel");

        content.remove();
        tm.service.stop();
    });

    it("connectMenuWeb preserves skipRestoreFocus across CONTROLLED.CLOSE", () => {
        const onOpenChange = vi.fn<(d: { readonly open: boolean }) => void>();
        const tm = createTestMachine(menu.machine, {
            id: "m-ctrl",
            open: true,
            onOpenChange,
        });

        tm.service.send({ type: "CLOSE", restoreFocus: false });
        expect(onOpenChange).toHaveBeenCalledWith({ open: false });

        tm.service.updateProps({ id: "m-ctrl", open: false, onOpenChange });
        expect(tm.service.context.get("skipRestoreFocus")).toBe(true);
        tm.service.stop();
    });

    it("connectMenuWeb sets aria-activedescendant directly for submenu trigger items", () => {
        const parent = createTestMachine(menu.machine, {
            id: "m-parent",
            defaultOpen: true,
        });
        const child = createTestMachine(menu.machine, {
            id: "m-child",
        });

        const parentApi = connectMenuWeb(parent.service);
        const childApi = connectMenuWeb(child.service);
        parentApi.setChild(child.service);
        childApi.setParent(parent.service);

        const triggerProps = parentApi.getTriggerItemProps(childApi);
        const triggerId = triggerProps.id as string;
        parentApi.setHighlightedValue(triggerId);

        const contentProps = connectMenuWeb(parent.service).getContentProps();
        expect(contentProps["aria-activedescendant"]).toBe(triggerId);

        child.service.stop();
        parent.service.stop();
    });

    it("combobox tolerates explicit undefined optional props without clobbering defaults", () => {
        const items = [{ value: "a", label: "Alpha" }];
        const collection = combobox.collection({
            items,
            itemToValue: (i) => i.value,
            itemToString: (i) => i.label,
        });
        const tm = createTestMachine(combobox.machine, {
            id: "cb-undef",
            collection,
            defaultValue: undefined,
            positioning: undefined,
            required: undefined,
            readOnly: undefined,
        } as combobox.Props);

        const api = connectComboboxWeb(
            tm.service as unknown as combobox.Service<{
                value: string;
                label: string;
            }>,
        );
        expect(api.value).toEqual([]);
        expect(api.currentPlacement).toBe("bottom-start");
        expect(api.getPositionerProps().style).toEqual({
            position: "absolute",
        });
        tm.service.stop();
    });

    it("connectComboboxWeb closes on blur when layer is enabled and cancels active item press", () => {
        const item = { value: "a", label: "Alpha" };
        const collection = combobox.collection({
            items: [item],
            itemToValue: (i) => i.value,
            itemToString: (i) => i.label,
        });
        const events: string[] = [];
        const source = createInteractionSource();
        source.subscribe((e) => events.push(e.type));

        const tm = createTestMachine(combobox.machine, {
            id: "cb-blur",
            collection,
            defaultOpen: true,
            itemInteractionSource: (v) => (v === "a" ? source : undefined),
        });

        const api = connectComboboxWeb(
            tm.service as unknown as combobox.Service<{
                value: string;
                label: string;
            }>,
        );
        const itemEl = document.createElement("div");
        const itemProps = api.getItemProps({ item });
        (itemProps.onPointerDown as (e: PointerEvent) => void)(
            pointerDownEvent(itemEl),
        );
        expect(events).toContain("press");

        const inputProps = api.getInputProps();
        (inputProps.onBlur as () => void)();

        expect(tm.service.state.hasTag("open")).toBe(false);
        expect(events).toContain("cancel");
        tm.service.stop();
    });
});
