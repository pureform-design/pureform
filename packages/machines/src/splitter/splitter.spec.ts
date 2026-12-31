import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import * as splitter from ".";

const panels = [{ id: "list" }, { id: "detail" }];

describe("splitter machine", () => {
    it("initializes equal sizes when defaultSize is omitted", () => {
        const service = createService(splitter.machine, {
            props: { id: "s1", panels },
        });
        service.start();
        const api = splitter.createApi(service);
        expect(api.size).toEqual([50, 50]);
        expect(api.getPanelSize("list")).toBe(50);
        expect(api.getPanelSize("detail")).toBe(50);
        expect(api.dragging).toBe(false);
        service.stop();
    });

    it("resizes by keyboard delta and respects panel limits", () => {
        const onResize = vi.fn<(details: splitter.ResizeDetails) => void>();
        const service = createService(splitter.machine, {
            props: {
                id: "s2",
                panels: [{ id: "list", minSize: "300px" }, { id: "detail" }],
                defaultSize: [40, 60],
                onResize,
            },
        });
        service.start();
        splitter.createApi(service).resizeBy("list:detail", 5, 1000);
        expect(splitter.createApi(service).size).toEqual([45, 55]);
        expect(onResize).toHaveBeenLastCalledWith({
            size: [45, 55],
            resizeTriggerId: "list:detail",
        });

        // 300px in 1000px room = 30% minimum
        splitter.createApi(service).resizeBy("list:detail", -50, 1000);
        expect(splitter.createApi(service).size).toEqual([30, 70]);
        service.stop();
    });

    it("handles drag start, move relative to start, and drag end", () => {
        const onResizeStart = vi.fn<() => void>();
        const onResizeEnd = vi.fn<(details: splitter.ResizeDetails) => void>();
        const service = createService(splitter.machine, {
            props: {
                id: "s3",
                panels,
                defaultSize: [30, 70],
                onResizeStart,
                onResizeEnd,
            },
        });
        service.start();
        splitter.createApi(service).startDrag("list:detail", 1000);
        expect(splitter.createApi(service).dragging).toBe(true);
        expect(
            splitter
                .createApi(service)
                .getResizeTriggerState({ id: "list:detail" }).dragging,
        ).toBe(true);
        expect(onResizeStart).toHaveBeenCalledTimes(1);

        splitter.createApi(service).moveDrag(15, 1000);
        expect(splitter.createApi(service).size).toEqual([45, 55]);
        splitter.createApi(service).moveDrag(20, 1000);
        expect(splitter.createApi(service).size).toEqual([50, 50]);

        splitter.createApi(service).endDrag();
        expect(splitter.createApi(service).dragging).toBe(false);
        expect(onResizeEnd).toHaveBeenCalledWith({
            size: [50, 50],
            resizeTriggerId: "list:detail",
        });
        service.stop();
    });

    it("re-resolves pixel defaultSize and controlled size when room is set", () => {
        const uncontrolled = createService(splitter.machine, {
            props: {
                id: "s-px-u",
                panels,
                defaultSize: ["200px", "800px"],
            },
        });
        uncontrolled.start();
        splitter.createApi(uncontrolled).setRoom(1000);
        expect(splitter.createApi(uncontrolled).size).toEqual([20, 80]);
        uncontrolled.stop();

        const controlled = createService(splitter.machine, {
            props: {
                id: "s-px-c",
                panels,
                size: ["300px", "700px"],
            },
        });
        controlled.start();
        splitter.createApi(controlled).setRoom(1000);
        expect(splitter.createApi(controlled).size).toEqual([30, 70]);
        controlled.stop();
    });

    it("resolves pixel defaultSize when moveDrag first supplies room", () => {
        const service = createService(splitter.machine, {
            props: {
                id: "s-move-room",
                panels,
                defaultSize: ["200px", "800px"],
            },
        });
        service.start();
        const api = splitter.createApi(service);
        api.startDrag("list:detail");
        api.moveDrag(0, 1000);
        api.endDrag();
        expect(splitter.createApi(service).size).toEqual([20, 80]);
        service.stop();
    });

    it("preserves user-resized panel proportions when panels are added", () => {
        const service = createService(splitter.machine, {
            props: { id: "s-add", panels },
        });
        service.start();
        splitter.createApi(service).setSize([70, 30]);
        service.updateProps({
            id: "s-add",
            panels: [...panels, { id: "extra" }],
        });
        const next = splitter.createApi(service).size;
        expect(next).toHaveLength(3);
        expect(next[0]! / next[1]!).toBeCloseTo(70 / 30, 5);
        expect(next[0]! + next[1]! + next[2]!).toBeCloseTo(100, 5);
        service.stop();
    });

    it("preserves user-resized panel sizes by id when panels are reordered", () => {
        const service = createService(splitter.machine, {
            props: { id: "s-reorder", panels },
        });
        service.start();
        splitter.createApi(service).setSize([70, 30]);
        service.updateProps({
            id: "s-reorder",
            panels: [panels[1]!, panels[0]!],
        });
        expect(splitter.createApi(service).size).toEqual([30, 70]);
        service.stop();
    });

    it("collapses and expands collapsible panels and fires callbacks (S9)", () => {
        const onCollapse =
            vi.fn<(details: splitter.ExpandCollapseDetails) => void>();
        const onExpand =
            vi.fn<(details: splitter.ExpandCollapseDetails) => void>();
        const service = createService(splitter.machine, {
            props: {
                id: "s-collapse",
                panels: [
                    {
                        id: "sidebar",
                        minSize: 20,
                        collapsible: true,
                        collapsedSize: 5,
                    },
                    { id: "main" },
                ],
                defaultSize: [30, 70],
                onCollapse,
                onExpand,
            },
        });
        service.start();

        expect(splitter.createApi(service).isPanelCollapsed("sidebar")).toBe(
            false,
        );
        splitter.createApi(service).collapsePanel("sidebar");
        expect(splitter.createApi(service).isPanelCollapsed("sidebar")).toBe(
            true,
        );
        expect(splitter.createApi(service).size).toEqual([5, 95]);
        expect(onCollapse).toHaveBeenCalledWith({
            id: "sidebar",
            index: 0,
            size: 5,
        });

        splitter.createApi(service).expandPanel("sidebar");
        expect(splitter.createApi(service).isPanelCollapsed("sidebar")).toBe(
            false,
        );
        expect(splitter.createApi(service).size).toEqual([30, 70]);
        expect(onExpand).toHaveBeenCalledWith({
            id: "sidebar",
            index: 0,
            size: 30,
        });
        service.stop();
    });

    it("snaps to collapsedSize when dragged past collapse threshold (Q3)", () => {
        const onCollapse = vi.fn();
        const onExpand = vi.fn();
        const service = createService(splitter.machine, {
            props: {
                id: "s-drag-collapse",
                panels: [
                    {
                        id: "left",
                        minSize: 20,
                        collapsible: true,
                        collapsedSize: 0,
                    },
                    { id: "right" },
                ],
                defaultSize: [30, 70],
                onCollapse,
                onExpand,
            },
        });
        service.start();

        // Threshold is halfway between 0 and 20 = 10%.
        splitter.createApi(service).startDrag("left:right", 1000);
        splitter.createApi(service).moveDrag(-22, 1000); // rawBefore = 8 <= 10 -> collapses
        expect(splitter.createApi(service).size).toEqual([0, 100]);
        expect(splitter.createApi(service).isPanelCollapsed("left")).toBe(true);
        expect(onCollapse).toHaveBeenCalledWith({
            id: "left",
            index: 0,
            size: 0,
        });

        // Dragging back past threshold expands.
        splitter.createApi(service).moveDrag(-5, 1000); // rawBefore = 25 > 10 -> expands
        expect(splitter.createApi(service).size).toEqual([25, 75]);
        expect(splitter.createApi(service).isPanelCollapsed("left")).toBe(
            false,
        );
        expect(onExpand).toHaveBeenCalledWith({
            id: "left",
            index: 0,
            size: 25,
        });
        splitter.createApi(service).endDrag();
        service.stop();
    });

    it("supports resizePanel, resetSizes, getItems, getPanels, getPanelById, and getLayout (S9)", () => {
        const service = createService(splitter.machine, {
            props: {
                id: "s-api",
                panels: [
                    { id: "a", minSize: 10, maxSize: 80 },
                    { id: "b", minSize: 10 },
                    { id: "c", minSize: 10 },
                ],
                defaultSize: [20, 50, 30],
            },
        });
        service.start();
        const api = splitter.createApi(service);
        expect(api.getLayout()).toBe("a:b:c");
        expect(api.getPanels().map((p) => p.id)).toEqual(["a", "b", "c"]);
        expect(api.getPanelById("b")).toEqual({ id: "b", minSize: 10 });
        expect(api.getPanelById("missing")).toBeUndefined();
        expect(api.getItems().map((item) => `${item.type}:${item.id}`)).toEqual(
            ["panel:a", "handle:a:b", "panel:b", "handle:b:c", "panel:c"],
        );

        api.resizePanel("a", 40);
        expect(splitter.createApi(service).size).toEqual([40, 30, 30]);

        splitter.createApi(service).resetSizes();
        expect(splitter.createApi(service).size).toEqual([20, 50, 30]);
        service.stop();
    });

    it("sorts panels by order prop and preserves pixel sizes when resizeBehavior is preserve-pixel-size (S10)", () => {
        const service = createService(splitter.machine, {
            props: {
                id: "s-s10",
                panels: [
                    { id: "second", order: 2 },
                    { id: "first", order: 1 },
                ],
                defaultSize: [20, 80],
                resizeBehavior: "preserve-pixel-size",
            },
        });
        service.start();
        expect(splitter.createApi(service).getLayout()).toBe("first:second");

        // Initial room 1000px -> first is 200px (20%), second is 800px (80%).
        splitter.createApi(service).setRoom(1000);
        splitter.createApi(service).setSize([20, 80]);

        // Room doubles to 2000px -> first stays 200px (10%), second takes 90%.
        splitter.createApi(service).setRoom(2000);
        expect(splitter.createApi(service).size[0]).toBeCloseTo(10, 5);
        expect(splitter.createApi(service).size[1]).toBeCloseTo(90, 5);

        // Room halves to 500px -> first stays 200px (40%), second takes 60%.
        splitter.createApi(service).setRoom(500);
        expect(splitter.createApi(service).size[0]).toBeCloseTo(40, 5);
        expect(splitter.createApi(service).size[1]).toBeCloseTo(60, 5);
        service.stop();
    });

    it("tracks hover and hover:temp states on triggers (S10)", () => {
        const service = createService(splitter.machine, {
            props: { id: "s-hover", panels },
        });
        service.start();

        splitter.createApi(service).hoverTrigger("list:detail");
        expect(service.state.get()).toBe("hover");
        expect(
            splitter
                .createApi(service)
                .getResizeTriggerState({ id: "list:detail" }).hovered,
        ).toBe(true);

        splitter.createApi(service).hoverTrigger("list:detail", true);
        expect(service.state.get()).toBe("hover:temp");
        expect(
            splitter
                .createApi(service)
                .getResizeTriggerState({ id: "list:detail" }).hoverTemp,
        ).toBe(true);

        splitter.createApi(service).unhoverTrigger("list:detail");
        expect(service.state.get()).toBe("idle");
        service.stop();
    });
});

describe("createSplitterRegistry (S21)", () => {
    it("hit-tests orthogonal triggers with fine/coarse margins and coordinates 2D drag", () => {
        const registry = splitter.createSplitterRegistry({
            hitAreaMargins: { fine: 5, coarse: 20 },
        });

        const hStart = vi.fn();
        const hMove = vi.fn();
        const hEnd = vi.fn();
        const vStart = vi.fn();
        const vMove = vi.fn();
        const vEnd = vi.fn();

        const unregH = registry.register({
            id: "h:a:b",
            orientation: "horizontal",
            getRect: () => ({ x: 100, y: 0, width: 4, height: 200 }),
            onDragStart: hStart,
            onDragMove: hMove,
            onDragEnd: hEnd,
        });
        registry.register({
            id: "v:top:bottom",
            orientation: "vertical",
            getRect: () => ({ x: 0, y: 100, width: 200, height: 4 }),
            onDragStart: vStart,
            onDragMove: vMove,
            onDragEnd: vEnd,
        });

        // Intersection at (102, 102)
        expect(registry.isIntersection({ x: 102, y: 102 }, "mouse")).toBe(true);
        expect(registry.hitTest({ x: 102, y: 102 }, "mouse")).toHaveLength(2);

        // Only horizontal trigger at (102, 20)
        expect(registry.isIntersection({ x: 102, y: 20 }, "mouse")).toBe(false);
        expect(registry.hitTest({ x: 102, y: 20 }, "mouse")).toHaveLength(1);

        // Coarse touch margin reaches (115, 115) while fine mouse margin does not
        expect(registry.isIntersection({ x: 115, y: 115 }, "mouse")).toBe(
            false,
        );
        expect(registry.isIntersection({ x: 115, y: 115 }, "touch")).toBe(true);

        // Start, move, and end 2D drag
        const active = registry.startDrag({ x: 102, y: 102 }, "mouse");
        expect(active).toHaveLength(2);
        expect(hStart).toHaveBeenCalledWith({ x: 102, y: 102 });
        expect(vStart).toHaveBeenCalledWith({ x: 102, y: 102 });

        registry.moveDrag({ x: 120, y: 130 });
        expect(hMove).toHaveBeenCalledWith({ x: 120, y: 130 });
        expect(vMove).toHaveBeenCalledWith({ x: 120, y: 130 });

        registry.endDrag();
        expect(hEnd).toHaveBeenCalledTimes(1);
        expect(vEnd).toHaveBeenCalledTimes(1);
        expect(registry.getActiveTriggers()).toHaveLength(0);

        unregH();
        expect(registry.getEntries()).toHaveLength(1);
        registry.clear();
        expect(registry.getEntries()).toHaveLength(0);
    });

    it("notifies active triggers onDragEnd when unregistered or cleared during an active drag", () => {
        const registry = splitter.createSplitterRegistry();
        const hEnd = vi.fn();
        const vEnd = vi.fn();

        registry.register({
            id: "h:a:b",
            orientation: "horizontal",
            getRect: () => ({ x: 100, y: 0, width: 4, height: 200 }),
            onDragEnd: hEnd,
        });
        registry.register({
            id: "v:top:bottom",
            orientation: "vertical",
            getRect: () => ({ x: 0, y: 100, width: 200, height: 4 }),
            onDragEnd: vEnd,
        });

        registry.startDrag({ x: 102, y: 102 }, "mouse");
        registry.unregister("h:a:b");
        expect(hEnd).toHaveBeenCalledTimes(1);
        expect(vEnd).toHaveBeenCalledTimes(0);

        registry.clear();
        expect(vEnd).toHaveBeenCalledTimes(1);
        // Subsequent endDrag does not double-notify
        registry.endDrag();
        expect(hEnd).toHaveBeenCalledTimes(1);
        expect(vEnd).toHaveBeenCalledTimes(1);
    });

    it("keeps collapsed state consistent across resizeBy/setSize, prototype keys, and respects sibling bounds", () => {
        const onExpand = vi.fn();
        const service = createService(splitter.machine, {
            props: {
                id: "sp-reconcile",
                panels: [
                    {
                        id: "toString",
                        collapsible: true,
                        collapsedSize: 0,
                        minSize: 20,
                    },
                    { id: "main", minSize: 20, maxSize: 80 },
                    { id: "extra", minSize: 10, maxSize: 50 },
                ],
                defaultSize: [30, 50, 20],
                onExpand,
            },
        });
        service.start();

        expect(splitter.createApi(service).isPanelCollapsed("toString")).toBe(
            false,
        );
        splitter.createApi(service).collapsePanel("toString");
        expect(splitter.createApi(service).isPanelCollapsed("toString")).toBe(
            true,
        );
        expect(splitter.createApi(service).size).toEqual([0, 80, 20]);

        // setSize away from collapsed clears collapsed state and emits onExpand
        splitter.createApi(service).setSize([25, 55, 20]);
        expect(splitter.createApi(service).isPanelCollapsed("toString")).toBe(
            false,
        );
        expect(onExpand).toHaveBeenCalledTimes(1);
        service.stop();

        // expandPanel stays collapsed when sibling cannot give minSize
        const onExpandBlocked = vi.fn();
        const blocked = createService(splitter.machine, {
            props: {
                id: "sp-expand-blocked",
                panels: [
                    {
                        id: "a",
                        collapsible: true,
                        collapsedSize: 0,
                        minSize: 30,
                    },
                    { id: "b", minSize: 80 },
                ],
                defaultSize: [0, 100],
                onExpand: onExpandBlocked,
            },
        });
        blocked.start();
        splitter.createApi(blocked).expandPanel("a");
        expect(splitter.createApi(blocked).isPanelCollapsed("a")).toBe(true);
        expect(splitter.createApi(blocked).size).toEqual([0, 100]);
        expect(onExpandBlocked).not.toHaveBeenCalled();
        blocked.stop();

        // collapsePanel rejects collapse when sibling + others cannot absorb freed space
        const capped = createService(splitter.machine, {
            props: {
                id: "sp-collapse-capped",
                panels: [
                    {
                        id: "a",
                        collapsible: true,
                        collapsedSize: 0,
                        minSize: 20,
                    },
                    { id: "b", minSize: 20, maxSize: 70 },
                ],
                defaultSize: [40, 60],
            },
        });
        capped.start();
        splitter.createApi(capped).collapsePanel("a");
        expect(splitter.createApi(capped).size).toEqual([40, 60]);
        expect(splitter.createApi(capped).isPanelCollapsed("a")).toBe(false);
        capped.stop();

        // resizePanel preserves collapsed sibling and respects target bounds
        const resizeSvc = createService(splitter.machine, {
            props: {
                id: "sp-resize-bounds",
                panels: [
                    { id: "a", minSize: 20, maxSize: 100 },
                    {
                        id: "b",
                        collapsible: true,
                        collapsedSize: 0,
                        minSize: 30,
                        maxSize: 60,
                    },
                ],
                defaultSize: [100, 0],
            },
        });
        resizeSvc.start();
        // Attempting to shrink a to 95 would leave collapsed b at 5 (below minSize 30), so it is rejected
        splitter.createApi(resizeSvc).resizePanel("a", 95);
        expect(splitter.createApi(resizeSvc).size).toEqual([100, 0]);
        // Shrinking a to 70 expands b to its minimum (30)
        splitter.createApi(resizeSvc).resizePanel("a", 70);
        expect(splitter.createApi(resizeSvc).size).toEqual([70, 30]);
        resizeSvc.stop();
    });

    it("distributes preserve-pixel-size overflow across all eligible panels", () => {
        const service = createService(splitter.machine, {
            props: {
                id: "sp-px-dist",
                resizeBehavior: "preserve-pixel-size",
                panels: [
                    { id: "a", minSize: 10, maxSize: 80 },
                    { id: "b", minSize: 10, maxSize: 20 },
                    { id: "c", minSize: 10, maxSize: 40 },
                ],
                defaultSize: [40, 20, 40],
            },
        });
        service.start();
        splitter.createApi(service).setRoom(1000);
        // Double container width so pixel sizes shrink as percentages and require distribution
        splitter.createApi(service).setRoom(2000);
        const sizes = splitter.createApi(service).size;
        const total = sizes.reduce((sum, v) => sum + v, 0);
        expect(total).toBeCloseTo(100, 4);
        expect(sizes[0]).toBeLessThanOrEqual(80);
        expect(sizes[1]).toBeLessThanOrEqual(20);
        expect(sizes[2]).toBeLessThanOrEqual(40);
        service.stop();
    });

    it("reconciles controlled size collapse transitions only when parent accepts the update", () => {
        const onCollapse = vi.fn();
        const onExpand = vi.fn();
        const onResize = vi.fn();
        const panels = [
            { id: "a", collapsible: true, collapsedSize: 0, minSize: 20 },
            { id: "b", minSize: 20 },
        ];
        const service = createService(splitter.machine, {
            props: {
                id: "sp-ctrl-collapse",
                panels,
                size: [0, 100],
                onResize,
                onCollapse,
                onExpand,
            },
        });
        service.start();
        expect(splitter.createApi(service).isPanelCollapsed("a")).toBe(true);

        // Proposing an expansion via setSize when parent rejects it must not emit onExpand
        splitter.createApi(service).setSize([40, 60]);
        expect(onResize).toHaveBeenCalledWith({
            size: [40, 60],
            resizeTriggerId: null,
        });
        expect(splitter.createApi(service).isPanelCollapsed("a")).toBe(true);
        expect(onExpand).not.toHaveBeenCalled();

        // When parent accepts the new controlled size, isPanelCollapsed updates and onExpand fires
        service.updateProps({
            id: "sp-ctrl-collapse",
            panels,
            size: [40, 60],
            onResize,
            onCollapse,
            onExpand,
        });
        expect(splitter.createApi(service).isPanelCollapsed("a")).toBe(false);
        expect(onExpand).toHaveBeenCalledTimes(1);
        expect(onExpand).toHaveBeenLastCalledWith({
            id: "a",
            index: 0,
            size: 40,
        });

        // Collapsing via controlled prop update emits onCollapse
        service.updateProps({
            id: "sp-ctrl-collapse",
            panels,
            size: [0, 100],
            onResize,
            onCollapse,
            onExpand,
        });
        expect(splitter.createApi(service).isPanelCollapsed("a")).toBe(true);
        expect(onCollapse).toHaveBeenCalledTimes(1);
        service.stop();
    });

    it("synchronizes controlled pixel-size baseline on setRoom so collapse emits onCollapse and preserves restore size", () => {
        const onCollapse = vi.fn();
        const onResize = vi.fn();
        const panels = [
            { id: "a", collapsible: true, collapsedSize: 0, minSize: 20 },
            { id: "b", minSize: 20 },
        ];
        const service = createService(splitter.machine, {
            props: {
                id: "sp-ctrl-px",
                panels,
                size: ["300px", "700px"],
                onResize,
                onCollapse,
            },
        });
        service.start();

        // Measure room so pixel sizes resolve to [30, 70]
        splitter.createApi(service).setRoom(1000);
        expect(splitter.createApi(service).size).toEqual([30, 70]);
        expect(splitter.createApi(service).isPanelCollapsed("a")).toBe(false);

        // Parent accepts collapse to [0, 100] -> emits onCollapse and saves 30% restore size
        service.updateProps({
            id: "sp-ctrl-px",
            panels,
            size: [0, 100],
            onResize,
            onCollapse,
        });
        expect(splitter.createApi(service).isPanelCollapsed("a")).toBe(true);
        expect(onCollapse).toHaveBeenCalledTimes(1);
        expect(onCollapse).toHaveBeenLastCalledWith({
            id: "a",
            index: 0,
            size: 0,
        });

        // Expanding proposes restoring to the saved 30% size
        onResize.mockClear();
        splitter.createApi(service).expandPanel("a");
        expect(onResize).toHaveBeenCalledWith({
            size: [30, 70],
            resizeTriggerId: null,
        });
        service.stop();
    });

    it("remaps controlled accepted-size baselines by panel ID when panels reorder", () => {
        const onCollapse = vi.fn();
        const onExpand = vi.fn();
        const onResize = vi.fn();
        const service = createService(splitter.machine, {
            props: {
                id: "sp-reorder-ctrl",
                panels: [
                    {
                        id: "a",
                        collapsible: true,
                        collapsedSize: 0,
                        minSize: 20,
                    },
                    { id: "b", minSize: 20 },
                ],
                size: [30, 70],
                onCollapse,
                onExpand,
                onResize,
            },
        });
        service.start();

        // Collapse panel a from 30 -> 0
        service.updateProps({
            id: "sp-reorder-ctrl",
            panels: [
                {
                    id: "a",
                    collapsible: true,
                    collapsedSize: 0,
                    minSize: 20,
                },
                { id: "b", minSize: 20 },
            ],
            size: [0, 100],
            onCollapse,
            onExpand,
            onResize,
        });
        expect(onCollapse).toHaveBeenCalledTimes(1);
        expect(onCollapse).toHaveBeenCalledWith({ id: "a", index: 0, size: 0 });

        // Reorder [a, b] -> [b, a] with matching sizes [100, 0]
        service.updateProps({
            id: "sp-reorder-ctrl",
            panels: [
                { id: "b", minSize: 20 },
                { id: "a", collapsible: true, collapsedSize: 0, minSize: 20 },
            ],
            size: [100, 0],
            onCollapse,
            onExpand,
            onResize,
        });

        // No duplicate onCollapse and saved restore size of 30 is preserved
        expect(onCollapse).toHaveBeenCalledTimes(1);
        expect(onExpand).not.toHaveBeenCalled();

        splitter.createApi(service).expandPanel("a");
        expect(onResize).toHaveBeenLastCalledWith({
            size: [70, 30],
            resizeTriggerId: null,
        });
        service.stop();
    });

    it("proposes pixel-preserving sizes in controlled mode without double-converting pixel strings", () => {
        const onResize = vi.fn();
        const service = createService(splitter.machine, {
            props: {
                id: "sp-ctrl-px-preserve",
                resizeBehavior: "preserve-pixel-size",
                panels: [
                    { id: "a", minSize: 10, maxSize: 90 },
                    { id: "b", minSize: 10, maxSize: 90 },
                ],
                size: [30, 70],
                onResize,
            },
        });
        service.start();
        splitter.createApi(service).setRoom(1000);
        expect(onResize).not.toHaveBeenCalled();

        splitter.createApi(service).setRoom(2000);
        expect(onResize).toHaveBeenCalledTimes(1);
        expect(onResize).toHaveBeenCalledWith({
            size: [15, 85],
            resizeTriggerId: null,
        });
        // Controlled value remains unchanged until parent accepts
        expect(splitter.createApi(service).size).toEqual([30, 70]);
        service.stop();
    });

    it("reconciles sibling expand transitions when collapsePanel gives space to a collapsed sibling", () => {
        const onCollapse = vi.fn();
        const onExpand = vi.fn();
        const service = createService(splitter.machine, {
            props: {
                id: "sp-collapse-sibling-expand",
                panels: [
                    {
                        id: "a",
                        collapsible: true,
                        collapsedSize: 0,
                        minSize: 20,
                    },
                    {
                        id: "b",
                        collapsible: true,
                        collapsedSize: 0,
                        minSize: 20,
                    },
                    { id: "c", minSize: 20 },
                ],
                defaultSize: [30, 0, 70],
                onCollapse,
                onExpand,
            },
        });
        service.start();
        expect(splitter.createApi(service).isPanelCollapsed("b")).toBe(true);

        splitter.createApi(service).collapsePanel("a");
        expect(splitter.createApi(service).size).toEqual([0, 30, 70]);
        expect(splitter.createApi(service).isPanelCollapsed("a")).toBe(true);
        expect(splitter.createApi(service).isPanelCollapsed("b")).toBe(false);
        expect(onCollapse).toHaveBeenCalledWith({ id: "a", index: 0, size: 0 });
        expect(onExpand).toHaveBeenCalledWith({ id: "b", index: 1, size: 30 });
        service.stop();
    });

    it("skips triggers removed by an earlier onDragStart callback in SplitterRegistry", () => {
        const registry = splitter.createSplitterRegistry();
        const events: string[] = [];
        let unregisterSecond: (() => void) | undefined;

        registry.register({
            id: "h",
            orientation: "horizontal",
            getRect: () => ({
                x: 98,
                y: 0,
                width: 4,
                height: 200,
                left: 98,
                right: 102,
                top: 0,
                bottom: 200,
            }),
            onDragStart: () => {
                events.push("h.start");
                unregisterSecond?.();
            },
            onDragEnd: () => events.push("h.end"),
        });
        unregisterSecond = registry.register({
            id: "v",
            orientation: "vertical",
            getRect: () => ({
                x: 0,
                y: 98,
                width: 200,
                height: 4,
                left: 0,
                right: 200,
                top: 98,
                bottom: 102,
            }),
            onDragStart: () => events.push("v.start"),
            onDragEnd: () => events.push("v.end"),
        });

        registry.startDrag({ x: 100, y: 100 }, "mouse");
        registry.endDrag();

        expect(events).toEqual(["h.start", "v.end", "h.end"]);
    });

    it("keeps preserve-pixel-size results outside the collapsed-to-minimum gap", () => {
        const onResize = vi.fn();
        const service = createService(splitter.machine, {
            props: {
                id: "sp-px-gap",
                resizeBehavior: "preserve-pixel-size",
                panels: [
                    {
                        id: "a",
                        collapsible: true,
                        collapsedSize: 0,
                        minSize: 20,
                    },
                    { id: "b", minSize: 0 },
                ],
                size: [20, 80],
                onResize,
            },
        });
        service.start();
        splitter.createApi(service).setRoom(1000);
        splitter.createApi(service).setRoom(2000);
        // Panel a stays at minSize (20) rather than entering the (0, 20) gap
        expect(onResize).not.toHaveBeenCalled();
        service.stop();
    });

    it("skips collapsed recipients that would remain below minSize during collapsePanel", () => {
        const onCollapse = vi.fn();
        const onExpand = vi.fn();
        const service = createService(splitter.machine, {
            props: {
                id: "sp-collapse-recipient-min",
                panels: [
                    {
                        id: "a",
                        collapsible: true,
                        collapsedSize: 0,
                        minSize: 10,
                    },
                    {
                        id: "b",
                        collapsible: true,
                        collapsedSize: 0,
                        minSize: 20,
                    },
                    { id: "c", minSize: 0, maxSize: 100 },
                ],
                defaultSize: [10, 0, 90],
                onCollapse,
                onExpand,
            },
        });
        service.start();
        splitter.createApi(service).collapsePanel("a");
        // b stays collapsed (10 < b.minSize 20) and c absorbs the freed 10%
        expect(splitter.createApi(service).size).toEqual([0, 0, 100]);
        expect(splitter.createApi(service).isPanelCollapsed("a")).toBe(true);
        expect(splitter.createApi(service).isPanelCollapsed("b")).toBe(true);
        expect(onCollapse).toHaveBeenCalledWith({ id: "a", index: 0, size: 0 });
        expect(onExpand).not.toHaveBeenCalled();
        service.stop();
    });

    it("emits expand transition callbacks after onResize when resetSizes restores a collapsed panel", () => {
        const calls: string[] = [];
        const service = createService(splitter.machine, {
            props: {
                id: "sp-reset-callbacks",
                panels: [
                    {
                        id: "a",
                        collapsible: true,
                        collapsedSize: 0,
                        minSize: 20,
                    },
                    { id: "b", minSize: 20 },
                ],
                defaultSize: [30, 70],
                onResize: () => calls.push("resize"),
                onCollapse: (d) => calls.push(`collapse:${d.id}:${d.size}`),
                onExpand: (d) => calls.push(`expand:${d.id}:${d.size}`),
            },
        });
        service.start();
        splitter.createApi(service).collapsePanel("a");
        calls.length = 0;

        splitter.createApi(service).resetSizes();
        expect(splitter.createApi(service).size).toEqual([30, 70]);
        expect(calls).toEqual(["resize", "expand:a:30"]);
        service.stop();
    });
});
