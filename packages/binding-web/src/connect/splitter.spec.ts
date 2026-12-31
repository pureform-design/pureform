import { createService } from "@pureform/fsm-core";
import * as splitter from "@pureform/machines/splitter";
import { afterEach, describe, expect, it } from "vitest";

import { connectSplitterWeb, endSplitterInteractions } from "./splitter";

function cursorStyleNodes(): NodeListOf<HTMLStyleElement> {
    return document.head.querySelectorAll(
        'style[data-pureform-splitter-cursor="true"]',
    );
}

afterEach(() => {
    for (const node of cursorStyleNodes()) {
        node.remove();
    }
    document.body.innerHTML = "";
});

describe("connectSplitterWeb", () => {
    it("toggles collapsible panel on Enter key and wires ids.label (S9)", () => {
        const service = createService(splitter.machine, {
            props: {
                id: "sp-enter",
                ids: {
                    label: (trigger) => `custom-label:${trigger}`,
                },
                panels: [
                    {
                        id: "nav",
                        minSize: 15,
                        collapsible: true,
                        collapsedSize: 0,
                    },
                    { id: "content" },
                ],
                defaultSize: [30, 70],
            },
        });
        service.start();

        const api = connectSplitterWeb(service);
        const labelProps = api.getLabelProps({ id: "nav:content" });
        expect(labelProps.id).toBe("custom-label:nav:content");

        const triggerProps = api.getResizeTriggerProps({ id: "nav:content" });
        expect(triggerProps["aria-labelledby"]).toBe(
            "custom-label:nav:content",
        );
        expect(
            api.getPanelProps({ id: "nav" })["data-collapsed"],
        ).toBeUndefined();

        const onKeyDown = triggerProps.onKeyDown as (e: KeyboardEvent) => void;
        const enterCollapse = new KeyboardEvent("keydown", {
            key: "Enter",
            cancelable: true,
        });
        onKeyDown(enterCollapse);
        expect(enterCollapse.defaultPrevented).toBe(true);
        expect(connectSplitterWeb(service).isPanelCollapsed("nav")).toBe(true);
        expect(
            connectSplitterWeb(service).getPanelProps({ id: "nav" })[
                "data-collapsed"
            ],
        ).toBe("");

        const enterExpand = new KeyboardEvent("keydown", {
            key: "Enter",
            cancelable: true,
        });
        (
            connectSplitterWeb(service).getResizeTriggerProps({
                id: "nav:content",
            }).onKeyDown as (e: KeyboardEvent) => void
        )(enterExpand);
        expect(connectSplitterWeb(service).isPanelCollapsed("nav")).toBe(false);
        expect(connectSplitterWeb(service).size).toEqual([30, 70]);

        service.stop();
    });

    it("tracks hover state and injects/cleans up <style nonce> drag cursor stylesheet (S10)", () => {
        const service = createService(splitter.machine, {
            props: {
                id: "sp-cursor",
                nonce: "test-csp-nonce",
                panels: [{ id: "a" }, { id: "b" }],
            },
        });
        service.start();

        const triggerEl = document.createElement("div");
        document.body.appendChild(triggerEl);

        const api1 = connectSplitterWeb(service);
        const triggerProps1 = api1.getResizeTriggerProps({ id: "a:b" });
        (triggerProps1.onPointerEnter as () => void)();
        expect(
            connectSplitterWeb(service).getResizeTriggerProps({ id: "a:b" })[
                "data-hover"
            ],
        ).toBe("");
        expect(
            connectSplitterWeb(service).getResizeTriggerProps({ id: "a:b" })[
                "data-state"
            ],
        ).toBe("hover");

        (triggerProps1.onPointerLeave as () => void)();
        expect(
            connectSplitterWeb(service).getResizeTriggerProps({ id: "a:b" })[
                "data-state"
            ],
        ).toBe("idle");

        // Start drag -> injects <style nonce="test-csp-nonce">
        const onPointerDown = connectSplitterWeb(service).getResizeTriggerProps(
            { id: "a:b" },
        ).onPointerDown as (e: PointerEvent) => void;
        onPointerDown({
            button: 0,
            clientX: 100,
            clientY: 50,
            pointerType: "mouse",
            currentTarget: triggerEl,
        } as unknown as PointerEvent);

        const styles = cursorStyleNodes();
        expect(styles).toHaveLength(1);
        expect(styles[0]!.getAttribute("nonce")).toBe("test-csp-nonce");
        expect(styles[0]!.textContent).toContain("col-resize");

        // Cleanup via endSplitterInteractions removes <style>
        endSplitterInteractions(service);
        expect(cursorStyleNodes()).toHaveLength(0);

        // Start drag again and verify service.stop() cleans up <style>
        onPointerDown({
            button: 0,
            clientX: 100,
            clientY: 50,
            pointerType: "mouse",
            currentTarget: triggerEl,
        } as unknown as PointerEvent);
        expect(cursorStyleNodes()).toHaveLength(1);

        service.stop();
        expect(cursorStyleNodes()).toHaveLength(0);
    });

    it("registers triggers in SplitterRegistry and coordinates 2D intersection drag (S21)", () => {
        const registry = splitter.createSplitterRegistry({
            hitAreaMargins: { fine: 6, coarse: 16 },
        });

        const hService = createService(splitter.machine, {
            props: {
                id: "sp-h",
                orientation: "horizontal",
                panels: [{ id: "left" }, { id: "right" }],
                defaultSize: [50, 50],
                registry,
            },
        });
        const vService = createService(splitter.machine, {
            props: {
                id: "sp-v",
                orientation: "vertical",
                panels: [{ id: "top" }, { id: "bottom" }],
                defaultSize: [50, 50],
                registry,
            },
        });
        hService.start();
        vService.start();

        const hRoot = document.createElement("div");
        hRoot.id = "splitter:sp-h";
        hRoot.style.cssText =
            "position:fixed;left:0;top:0;width:200px;height:200px;display:flex;";
        const hTrigger = document.createElement("div");
        hTrigger.setAttribute("data-part", "resize-trigger");
        hTrigger.style.cssText =
            "position:fixed;left:98px;top:0;width:4px;height:200px;";
        hRoot.appendChild(hTrigger);

        const vRoot = document.createElement("div");
        vRoot.id = "splitter:sp-v";
        vRoot.style.cssText =
            "position:fixed;left:0;top:0;width:200px;height:200px;display:flex;flex-direction:column;";
        const vTrigger = document.createElement("div");
        vTrigger.setAttribute("data-part", "resize-trigger");
        vTrigger.style.cssText =
            "position:fixed;left:0;top:98px;width:200px;height:4px;";
        vRoot.appendChild(vTrigger);

        document.body.append(hRoot, vRoot);

        const hProps = connectSplitterWeb(hService).getResizeTriggerProps({
            id: "left:right",
        });
        const vProps = connectSplitterWeb(vService).getResizeTriggerProps({
            id: "top:bottom",
        });

        const hRef = hProps.ref as (el: HTMLElement | null) => void;
        const vRef = vProps.ref as (el: HTMLElement | null) => void;
        hRef(hTrigger);
        vRef(vTrigger);

        expect(registry.getEntries()).toHaveLength(2);
        expect(registry.isIntersection({ x: 100, y: 100 }, "mouse")).toBe(true);

        // Drag from intersection (100, 100) to (120, 130)
        (hProps.onPointerDown as (e: PointerEvent) => void)({
            button: 0,
            clientX: 100,
            clientY: 100,
            pointerType: "mouse",
            currentTarget: hTrigger,
        } as unknown as PointerEvent);

        // Intersection drag uses "move" cursor
        expect(cursorStyleNodes()[0]!.textContent).toContain("move");

        window.dispatchEvent(
            new PointerEvent("pointermove", { clientX: 120, clientY: 130 }),
        );
        expect(connectSplitterWeb(hService).size[0]).toBeGreaterThan(50);
        expect(connectSplitterWeb(vService).size[0]).toBeGreaterThan(50);

        window.dispatchEvent(new PointerEvent("pointerup"));
        expect(cursorStyleNodes()).toHaveLength(0);

        // Unmounting ref unregisters trigger
        hRef(null);
        expect(registry.getEntries()).toHaveLength(1);

        // Stopping service unregisters remaining trigger
        vService.stop();
        expect(registry.getEntries()).toHaveLength(0);
        hService.stop();
    });

    it("excludes disabled triggers from registry, reconciles config changes, and ends intersection drag on dispose", () => {
        const registry = splitter.createSplitterRegistry();
        const hService = createService(splitter.machine, {
            props: {
                id: "sp-cfg-h",
                orientation: "horizontal",
                panels: [{ id: "a" }, { id: "b" }],
                defaultSize: [50, 50],
                registry,
            },
        });
        const vService = createService(splitter.machine, {
            props: {
                id: "sp-cfg-v",
                orientation: "vertical",
                panels: [{ id: "top" }, { id: "bottom" }],
                defaultSize: [50, 50],
                registry,
            },
        });
        hService.start();
        vService.start();

        const hTrigger = document.createElement("div");
        hTrigger.getBoundingClientRect = () =>
            ({ left: 98, top: 0, width: 4, height: 200 }) as DOMRect;
        const vTrigger = document.createElement("div");
        vTrigger.getBoundingClientRect = () =>
            ({ left: 0, top: 98, width: 200, height: 4 }) as DOMRect;

        // Disabled trigger is excluded from registry
        const disabledProps = connectSplitterWeb(
            hService,
        ).getResizeTriggerProps({
            id: "a:b",
            disabled: true,
        });
        const hRef = disabledProps.ref as (el: HTMLElement | null) => void;
        hRef(hTrigger);
        expect(registry.getEntries()).toHaveLength(0);

        // Enabling trigger reconciles mounted ref and registers it
        const enabledProps = connectSplitterWeb(hService).getResizeTriggerProps(
            { id: "a:b", disabled: false },
        );
        expect(registry.getEntries()).toHaveLength(1);

        // Register vertical trigger and start intersection drag
        const vProps = connectSplitterWeb(vService).getResizeTriggerProps({
            id: "top:bottom",
        });
        (vProps.ref as (el: HTMLElement | null) => void)(vTrigger);
        expect(registry.getEntries()).toHaveLength(2);

        (enabledProps.onPointerDown as (e: PointerEvent) => void)({
            button: 0,
            clientX: 100,
            clientY: 100,
            pointerType: "mouse",
            currentTarget: hTrigger,
        } as unknown as PointerEvent);
        expect(vService.state.matches("dragging")).toBe(true);

        // Disposing owner ends coordinated drag on peer splitter
        hService.stop();
        expect(vService.state.matches("dragging")).toBe(false);
        expect(registry.getActiveTriggers()).toHaveLength(0);
        vService.stop();
    });

    it("preserves machine panel order in splitterRelease with mixed explicit and omitted orders", async () => {
        const { splitterRelease } = await import("../splitter-release");
        const service = createService(splitter.machine, {
            props: {
                id: "sp-mixed-order",
                panels: [
                    { id: "a", order: 2, minSize: 10 },
                    { id: "b", order: 3, minSize: 10 },
                    {
                        id: "c",
                        collapsible: true,
                        collapsedSize: 0,
                        minSize: 20,
                    },
                ],
                defaultSize: [40, 0, 60],
            },
        });
        service.start();
        const ordered = service.computed("orderedPanels");
        expect(ordered.map((p) => p.id)).toEqual(["a", "c", "b"]);

        const root = document.createElement("div");
        root.getBoundingClientRect = () =>
            ({ width: 1000, height: 100 }) as DOMRect;
        for (const panel of ordered) {
            const el = document.createElement("div");
            el.setAttribute("data-part", "panel");
            el.dataset.id = panel.id;
            root.appendChild(el);
        }
        document.body.appendChild(root);

        // Panel c is collapsed at index 1; releasing trigger "a:c" must preserve c's collapsed size
        const released = splitterRelease({
            root,
            horizontal: true,
            trigger: "a:c",
            sizes: [40, 0, 60],
            panels: ordered,
            velocity: 0,
        });
        expect(released).toBeUndefined();
        service.stop();
    });

    it("selects release animation targets by panel data-id when DOM order differs from machine order", async () => {
        const { splitterRelease } = await import("../splitter-release");
        const service = createService(splitter.machine, {
            props: {
                id: "sp-dom-order",
                panels: [
                    { id: "a", order: 2, minSize: 10, maxSize: 90 },
                    { id: "b", order: 3, minSize: 10, maxSize: 90 },
                    { id: "c", order: 1, minSize: 10, maxSize: 90 },
                ],
                defaultSize: [20, 38, 42],
            },
        });
        service.start();
        const ordered = service.computed("orderedPanels");
        expect(ordered.map((p) => p.id)).toEqual(["c", "a", "b"]);

        // DOM order [a, b, c] differs from machine order [c, a, b]
        const root = document.createElement("div");
        root.getBoundingClientRect = () =>
            ({ width: 1000, height: 100 }) as DOMRect;
        const elA = document.createElement("div");
        elA.setAttribute("data-part", "panel");
        elA.setAttribute("data-id", "a");
        const elB = document.createElement("div");
        elB.setAttribute("data-part", "panel");
        elB.setAttribute("data-id", "b");
        const elC = document.createElement("div");
        elC.setAttribute("data-part", "panel");
        elC.setAttribute("data-id", "c");
        root.append(elA, elB, elC);
        document.body.appendChild(root);

        const released = splitterRelease({
            root,
            horizontal: true,
            trigger: "a:b",
            sizes: [20, 38, 42],
            panels: ordered,
            anchors: [{ proportion: 0.5 }],
            velocity: 0,
        });
        expect(released).toBeDefined();
        // Spring transition applies to panels a and b, not unchanged panel c
        expect(elA.style.transition).toContain("flex-grow");
        expect(elB.style.transition).toContain("flex-grow");
        expect(elC.style.transition).toBe("");
        released?.stopSettle();
        service.stop();
    });
});
