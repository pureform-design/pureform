import { createInteractionSource } from "@pureform/binding-core/interaction";
import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import * as menu from "./menu";

describe("menu machine (pure FSM)", () => {
    it("opens, closes, and toggles when uncontrolled", () => {
        const onOpenChange = vi.fn();
        const service = createService(menu.machine, {
            props: { id: "file", onOpenChange },
        });
        service.start();
        expect(menu.createApi(service).open).toBe(false);

        service.send({ type: "TOGGLE" });
        expect(menu.createApi(service).open).toBe(true);
        expect(onOpenChange).toHaveBeenLastCalledWith({ open: true });

        service.send({ type: "CLOSE" });
        expect(menu.createApi(service).open).toBe(false);
        expect(onOpenChange).toHaveBeenLastCalledWith({ open: false });
        service.stop();
    });

    it("enforces strict controlled open state", () => {
        const onOpenChange = vi.fn();
        const service = createService(menu.machine, {
            props: { id: "ctrl", open: false, onOpenChange },
        });
        service.start();

        service.send({ type: "OPEN" });
        expect(menu.createApi(service).open).toBe(false);
        expect(onOpenChange).toHaveBeenCalledWith({ open: true });

        service.updateProps({ id: "ctrl", open: true, onOpenChange });
        expect(menu.createApi(service).open).toBe(true);

        service.send({ type: "CLOSE" });
        expect(menu.createApi(service).open).toBe(true);
        expect(onOpenChange).toHaveBeenCalledWith({ open: false });

        service.updateProps({ id: "ctrl", open: false, onOpenChange });
        expect(menu.createApi(service).open).toBe(false);
        service.stop();
    });

    it("hovers the highlighted item via itemInteractionSource and clears hover on close", () => {
        const sources = new Map<
            string,
            ReturnType<typeof createInteractionSource>
        >();
        const sourceFor = (value: string) => {
            if (!sources.has(value))
                sources.set(value, createInteractionSource());
            return sources.get(value)!;
        };
        const service = createService(menu.machine, {
            props: {
                id: "edit",
                defaultOpen: true,
                itemInteractionSource: sourceFor,
            },
        });
        service.start();

        menu.createApi(service).setHighlightedValue("copy");
        expect(sourceFor("copy").state.hovered).toBe(true);

        menu.createApi(service).setHighlightedValue("paste");
        expect(sourceFor("copy").state.hovered).toBe(false);
        expect(sourceFor("paste").state.hovered).toBe(true);

        menu.createApi(service).close();
        expect(menu.createApi(service).highlightedValue).toBeNull();
        expect(sourceFor("paste").state.hovered).toBe(false);
        service.stop();
    });

    it("clears synthetic hover when an open highlighted menu stops without closing", () => {
        const source = createInteractionSource();
        const service = createService(menu.machine, {
            props: {
                id: "unmount",
                defaultOpen: true,
                itemInteractionSource: (value) =>
                    value === "copy" ? source : undefined,
            },
        });
        service.start();

        menu.createApi(service).setHighlightedValue("copy");
        expect(source.state.hovered).toBe(true);

        service.stop();
        expect(source.state.hovered).toBe(false);
    });

    it("selects items, toggles option items, and closes the parent/child submenu tree", () => {
        const onSelect = vi.fn();
        const onCheckedChange = vi.fn();
        const parent = createService(menu.machine, {
            props: { id: "parent", defaultOpen: true },
        });
        const child = createService(menu.machine, {
            props: { id: "child", defaultOpen: true, onSelect },
        });
        parent.start();
        child.start();
        menu.createApi(parent).setChild(child);
        menu.createApi(child).setParent(parent);

        child.send({
            type: "ITEM.SELECT",
            value: "grid",
            optionType: "checkbox",
            checked: false,
            onCheckedChange,
            closeOnSelect: false,
        });
        expect(onCheckedChange).toHaveBeenCalledWith(true);
        expect(onSelect).toHaveBeenCalledWith({ value: "grid" });
        expect(menu.createApi(child).open).toBe(true);
        expect(menu.createApi(parent).open).toBe(true);

        child.send({ type: "ITEM.SELECT", value: "export" });
        expect(onSelect).toHaveBeenCalledWith({ value: "export" });
        expect(menu.createApi(parent).open).toBe(false);
        expect(menu.createApi(child).open).toBe(false);

        child.stop();
        parent.stop();
    });

    it("records anchorPoint when opened via CONTEXT_MENU and clears it on regular OPEN", () => {
        const service = createService(menu.machine, {
            props: { id: "ctx" },
        });
        service.start();

        service.send({ type: "CONTEXT_MENU", point: { x: 120, y: 240 } });
        expect(menu.createApi(service).open).toBe(true);
        expect(menu.createApi(service).anchorPoint).toEqual({ x: 120, y: 240 });

        service.send({ type: "CLOSE" });
        service.send({ type: "OPEN" });
        expect(menu.createApi(service).anchorPoint).toBeNull();
        service.stop();
    });
});

describe("isContextMenuKey", () => {
    it("is the context menu key, or Shift+F10 alone", () => {
        expect(menu.isContextMenuKey({ key: "ContextMenu" })).toBe(true);
        expect(menu.isContextMenuKey({ key: "F10", shiftKey: true })).toBe(
            true,
        );
        expect(menu.isContextMenuKey({ key: "F10" })).toBe(false);
        expect(
            menu.isContextMenuKey({
                key: "F10",
                shiftKey: true,
                ctrlKey: true,
            }),
        ).toBe(false);
        expect(menu.isContextMenuKey({ key: "Enter" })).toBe(false);
    });
});
