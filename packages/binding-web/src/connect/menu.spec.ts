import { createService } from "@pureform/fsm-core";
import * as menu from "@pureform/machines/menu";
import { afterEach, describe, expect, it, vi } from "vitest";

import { connectMenuWeb, getIntentPolygon, isPointInPolygon } from "./menu";

const cleanups: (() => void)[] = [];

afterEach(() => {
    while (cleanups.length > 0) {
        cleanups.pop()!();
    }
    document.body.innerHTML = "";
});

describe("submenu pointer-intent safe-triangle polygon helpers", () => {
    const rightSubmenu = { left: 200, right: 360, top: 100, bottom: 300 };

    it("detects diagonal movement toward a right-side submenu as inside the intent polygon", () => {
        const polygon = getIntentPolygon(
            { x: 100, y: 120 },
            rightSubmenu,
            "right-start",
        );
        // Halfway across gap (x=150): top edge y=110, bottom edge y=210
        expect(isPointInPolygon(polygon, { x: 150, y: 180 })).toBe(true);
        // Inside the submenu rect itself
        expect(isPointInPolygon(polygon, { x: 250, y: 200 })).toBe(true);
        // Moving straight down below the safe triangle
        expect(isPointInPolygon(polygon, { x: 150, y: 260 })).toBe(false);
        // Moving away to the left
        expect(isPointInPolygon(polygon, { x: 80, y: 150 })).toBe(false);
    });

    it("supports left, bottom, and top submenu placements", () => {
        const leftRect = { left: 0, right: 100, top: 50, bottom: 250 };
        const leftPoly = getIntentPolygon(
            { x: 200, y: 100 },
            leftRect,
            "left-start",
        );
        expect(isPointInPolygon(leftPoly, { x: 150, y: 150 })).toBe(true);
        expect(isPointInPolygon(leftPoly, { x: 220, y: 100 })).toBe(false);

        const bottomRect = { left: 50, right: 250, top: 200, bottom: 320 };
        const bottomPoly = getIntentPolygon(
            { x: 150, y: 100 },
            bottomRect,
            "bottom-start",
        );
        expect(isPointInPolygon(bottomPoly, { x: 150, y: 150 })).toBe(true);
        expect(isPointInPolygon(bottomPoly, { x: 150, y: 80 })).toBe(false);

        const topRect = { left: 50, right: 250, top: 20, bottom: 120 };
        const topPoly = getIntentPolygon(
            { x: 150, y: 220 },
            topRect,
            "top-start",
        );
        expect(isPointInPolygon(topPoly, { x: 150, y: 170 })).toBe(true);
        expect(isPointInPolygon(topPoly, { x: 150, y: 240 })).toBe(false);
    });

    it("returns false for degenerate polygons with fewer than 3 points", () => {
        expect(isPointInPolygon([], { x: 0, y: 0 })).toBe(false);
        expect(
            isPointInPolygon(
                [
                    { x: 0, y: 0 },
                    { x: 10, y: 10 },
                ],
                { x: 5, y: 5 },
            ),
        ).toBe(false);
    });
});

describe("connectMenuWeb (Slice 7 parity)", () => {
    it("supports multi-trigger switching, custom function ids, and InteractOutsideHandlers", () => {
        const onTriggerValueChange = vi.fn();
        const onPointerDownOutside = vi.fn();
        const onRequestDismiss = vi.fn();
        const persistent = document.createElement("button");
        document.body.appendChild(persistent);

        const service = createService(menu.machine, {
            props: {
                id: "menu-mt",
                ids: {
                    trigger: (v) => `m-trg-${v}`,
                    contextTrigger: (v) => `m-ctx-${v}`,
                    arrow: "m-arrow",
                },
                onTriggerValueChange,
                onPointerDownOutside,
                onRequestDismiss,
                persistentElements: [() => persistent],
            },
        });
        service.start();
        cleanups.push(() => service.stop());

        const t1 = document.createElement("button");
        const t2 = document.createElement("button");
        const content = document.createElement("div");
        document.body.append(t1, t2, content);

        const api0 = connectMenuWeb(service);
        const p1 = api0.getTriggerProps({ value: "one" });
        const p2 = api0.getTriggerProps({ value: "two" });
        expect(p1.id).toBe("m-trg-one");
        expect(p2.id).toBe("m-trg-two");
        expect(api0.getContextTriggerProps({ value: "row" }).id).toBe(
            "m-ctx-row",
        );

        (p1.ref as (el: HTMLElement | null) => void)(t1);
        (p2.ref as (el: HTMLElement | null) => void)(t2);
        (api0.getContentProps().ref as (el: HTMLElement | null) => void)(
            content,
        );

        // Open via trigger "one"
        (p1.onClick as (e: MouseEvent) => void)(new MouseEvent("click"));
        const api1 = connectMenuWeb(service);
        expect(api1.open).toBe(true);
        expect(api1.triggerValue).toBe("one");
        expect(api1.getContentProps()["aria-labelledby"]).toBe("m-trg-one");
        expect(api1.getTriggerProps({ value: "one" })["data-current"]).toBe("");
        expect(
            api1.getTriggerProps({ value: "two" })["data-current"],
        ).toBeUndefined();

        // Click trigger "two" switches without closing
        (
            api1.getTriggerProps({ value: "two" }).onClick as (
                e: MouseEvent,
            ) => void
        )(new MouseEvent("click"));
        expect(connectMenuWeb(service).open).toBe(true);
        expect(connectMenuWeb(service).triggerValue).toBe("two");
        expect(onTriggerValueChange).toHaveBeenCalledWith({ value: "two" });

        // Clicking persistent element does NOT dismiss
        persistent.dispatchEvent(
            new PointerEvent("pointerdown", { bubbles: true }),
        );
        expect(connectMenuWeb(service).open).toBe(true);
        expect(onPointerDownOutside).not.toHaveBeenCalled();

        // Clicking outside fires granular handlers and dismisses
        const outside = document.createElement("div");
        document.body.appendChild(outside);
        outside.dispatchEvent(
            new PointerEvent("pointerdown", { bubbles: true }),
        );
        expect(onPointerDownOutside).toHaveBeenCalledTimes(1);
        expect(onRequestDismiss).toHaveBeenCalledTimes(1);
        expect(connectMenuWeb(service).open).toBe(false);
    });

    it("keeps submenu open when moving diagonally inside the intent polygon across a sibling item", () => {
        const parent = createService(menu.machine, {
            props: { id: "parent", defaultOpen: true },
        });
        const child = createService(menu.machine, {
            props: {
                id: "child",
                positioning: { placement: "right-start" },
            },
        });
        parent.start();
        child.start();
        cleanups.push(() => {
            child.stop();
            parent.stop();
        });

        const parentContent = document.createElement("div");
        const childContent = document.createElement("div");
        document.body.append(parentContent, childContent);

        vi.spyOn(childContent, "getBoundingClientRect").mockReturnValue({
            left: 200,
            right: 360,
            top: 100,
            bottom: 300,
            width: 160,
            height: 200,
            x: 200,
            y: 100,
            toJSON: () => ({}),
        });

        const parentApi0 = connectMenuWeb(parent);
        const childApi0 = connectMenuWeb(child);
        parentApi0.setChild(child);
        childApi0.setParent(parent);

        (parentApi0.getContentProps().ref as (el: HTMLElement | null) => void)(
            parentContent,
        );
        (childApi0.getContentProps().ref as (el: HTMLElement | null) => void)(
            childContent,
        );

        // Hover submenu trigger to open child submenu
        const triggerItemProps = connectMenuWeb(parent).getTriggerItemProps(
            connectMenuWeb(child),
        );
        (triggerItemProps.onPointerMove as (e: PointerEvent) => void)(
            new PointerEvent("pointermove", { clientX: 100, clientY: 120 }),
        );
        expect(connectMenuWeb(child).open).toBe(true);

        // Leave submenu trigger heading toward submenu
        (triggerItemProps.onPointerLeave as (e: PointerEvent) => void)(
            new PointerEvent("pointerleave", { clientX: 100, clientY: 120 }),
        );

        // Cross sibling item inside the safe triangle: submenu stays open
        const siblingProps = connectMenuWeb(parent).getItemProps({
            value: "sibling",
        });
        (siblingProps.onPointerMove as (e: PointerEvent) => void)(
            new PointerEvent("pointermove", { clientX: 150, clientY: 180 }),
        );
        expect(connectMenuWeb(child).open).toBe(true);
        expect(connectMenuWeb(parent).highlightedValue).not.toBe("sibling");

        // Move outside the safe triangle: submenu closes and sibling highlights
        (siblingProps.onPointerMove as (e: PointerEvent) => void)(
            new PointerEvent("pointermove", { clientX: 150, clientY: 260 }),
        );
        expect(connectMenuWeb(child).open).toBe(false);
        expect(connectMenuWeb(parent).highlightedValue).toBe("sibling");
    });

    it("supports navigate, modifiers on item click, initialFocusEl/finalFocusEl, and missing DOM getters", async () => {
        const navigate = vi.fn();
        const onSelect = vi.fn();
        const initialFocus = document.createElement("button");
        const finalFocus = document.createElement("button");
        document.body.append(initialFocus, finalFocus);

        const service = createService(menu.machine, {
            props: {
                id: "extras",
                ids: { arrow: "extras-arrow" },
                navigate,
                onSelect,
                initialFocusEl: () => initialFocus,
                finalFocusEl: () => finalFocus,
            },
        });
        service.start();
        cleanups.push(() => service.stop());

        const content = document.createElement("div");
        content.appendChild(initialFocus);
        document.body.appendChild(content);

        const api0 = connectMenuWeb(service);
        (api0.getContentProps().ref as (el: HTMLElement | null) => void)(
            content,
        );

        // Open -> initialFocusEl receives focus
        api0.setOpen(true);
        await new Promise((resolve) => requestAnimationFrame(resolve));
        expect(document.activeElement).toBe(initialFocus);

        const apiOpen = connectMenuWeb(service);

        // Missing DOM getters
        expect(apiOpen.getIndicatorProps()).toMatchObject({
            "data-state": "open",
            "data-scope": "menu",
            "data-part": "indicator",
        });
        expect(apiOpen.getArrowProps()).toMatchObject({
            id: "extras-arrow",
            "aria-hidden": true,
            "data-scope": "menu",
            "data-part": "arrow",
        });
        expect(apiOpen.getArrowTipProps()).toMatchObject({
            "data-scope": "menu",
            "data-part": "arrow-tip",
        });
        expect(apiOpen.getSeparatorProps()).toMatchObject({
            role: "separator",
            "aria-orientation": "horizontal",
            "data-scope": "menu",
            "data-part": "separator",
        });
        expect(
            apiOpen.getItemIndicatorProps({
                value: "opt",
                type: "checkbox",
                checked: true,
            }),
        ).toMatchObject({
            hidden: false,
            "data-state": "checked",
            "data-scope": "menu",
            "data-part": "item-indicator",
        });
        expect(
            apiOpen.getItemTextProps({
                value: "opt",
                type: "checkbox",
                checked: false,
            }),
        ).toMatchObject({
            "data-state": "unchecked",
            "data-scope": "menu",
            "data-part": "item-text",
        });

        // Link item click triggers navigate + passes modifiers to onSelect + closes -> finalFocusEl receives focus
        const link = document.createElement("a");
        link.setAttribute("href", "/settings");
        content.appendChild(link);
        const itemProps = apiOpen.getItemProps({ value: "settings" });
        const clickEvent = new MouseEvent("click", {
            bubbles: true,
            cancelable: true,
            shiftKey: true,
            metaKey: true,
        });
        Object.defineProperty(clickEvent, "currentTarget", { value: link });
        (itemProps.onClick as (e: MouseEvent) => void)(clickEvent);

        expect(navigate).toHaveBeenCalledWith({
            value: "settings",
            node: link,
            href: "/settings",
        });
        expect(onSelect).toHaveBeenCalledWith({
            value: "settings",
            modifiers: {
                shiftKey: true,
                ctrlKey: false,
                metaKey: true,
                altKey: false,
            },
        });
        expect(connectMenuWeb(service).open).toBe(false);
        expect(document.activeElement).toBe(finalFocus);
    });

    it("publishes --available-width and --available-height for point-anchored context menus when fitViewport is enabled", () => {
        const service = createService(menu.machine, {
            props: {
                id: "ctx-fit",
                positioning: { fitViewport: true, overflowPadding: 12 },
            },
        });
        service.start();
        cleanups.push(() => service.stop());

        const positioner = document.createElement("div");
        const content = document.createElement("div");
        positioner.appendChild(content);
        document.body.appendChild(positioner);

        const api = connectMenuWeb(service);
        (api.getPositionerProps().ref as (el: HTMLElement | null) => void)(
            positioner,
        );
        (api.getContentProps().ref as (el: HTMLElement | null) => void)(
            content,
        );

        const ctxTriggerProps = api.getContextTriggerProps();
        (ctxTriggerProps.onContextMenu as (e: MouseEvent) => void)(
            new MouseEvent("contextmenu", {
                bubbles: true,
                cancelable: true,
                clientX: 40,
                clientY: 60,
            }),
        );

        expect(positioner.style.getPropertyValue("--available-width")).toBe(
            `${Math.max(0, window.innerWidth - 24)}px`,
        );
        expect(positioner.style.getPropertyValue("--available-height")).toBe(
            `${Math.max(0, window.innerHeight - 24)}px`,
        );

        connectMenuWeb(service).setOpen(false);
        expect(positioner.style.getPropertyValue("--available-width")).toBe("");
        expect(positioner.style.getPropertyValue("--available-height")).toBe(
            "",
        );
        positioner.remove();
    });
});
