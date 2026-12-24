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
});
