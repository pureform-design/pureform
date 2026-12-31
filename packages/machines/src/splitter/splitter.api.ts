import { splitterLimits, splitterPercent } from "@pureform/binding-core";

import type {
    ResizeTriggerProps,
    SplitterApi,
    SplitterItem,
    SplitterService,
} from "./splitter.types";

const EPSILON = 0.01;

export function createApi(service: SplitterService): SplitterApi {
    const size = service.context.get("size");
    const dragging = service.state.matches("dragging");
    const activeResizeId = service.context.get("activeResizeId");
    const focusedId = service.context.get("focusedId");
    const hoveredId = service.context.get("hoveredId");
    const hoverTempId = service.context.get("hoverTempId");
    const collapsedPanels = service.context.get("collapsedPanels");
    const room = service.context.get("room");
    const panels = service.computed("orderedPanels");
    const limits = splitterLimits(panels, room);

    return {
        size,
        dragging,
        activeResizeId,
        focusedId,
        hoveredId,
        hoverTempId,
        room,

        setSize(next) {
            service.send({ type: "SIZE.SET", size: next });
        },

        setRoom(nextRoom) {
            service.send({ type: "ROOM.SET", room: nextRoom });
        },

        getPanelSize(id) {
            const index = panels.findIndex((panel) => panel.id === id);
            return index < 0 ? 0 : (size[index] ?? 0);
        },

        getPanelBounds(index) {
            const limit = limits[index];
            return {
                min: limit?.min ?? 0,
                max: limit?.max ?? 100,
            };
        },

        getResizeTriggerState(props: ResizeTriggerProps) {
            return {
                dragging: dragging && activeResizeId === props.id,
                focused: focusedId === props.id,
                hovered: hoveredId === props.id,
                hoverTemp: hoverTempId === props.id,
                disabled: Boolean(props.disabled),
            };
        },

        isPanelCollapsed(id) {
            const index = panels.findIndex((panel) => panel.id === id);
            if (index < 0) return false;
            const panel = panels[index]!;
            if (!panel.collapsible) return false;
            const cPct = splitterPercent(panel.collapsedSize, room, 0);
            return (
                id in collapsedPanels || (size[index] ?? 0) <= cPct + EPSILON
            );
        },

        collapsePanel(id) {
            service.send({ type: "PANEL.COLLAPSE", id });
        },

        expandPanel(id, minSize) {
            service.send({ type: "PANEL.EXPAND", id, minSize });
        },

        resetSizes() {
            service.send({ type: "SIZES.RESET" });
        },

        resizePanel(id, nextSize) {
            service.send({ type: "PANEL.RESIZE", id, size: nextSize });
        },

        getItems() {
            const items: SplitterItem[] = [];
            for (let i = 0; i < panels.length; i++) {
                const panel = panels[i]!;
                items.push({
                    type: "panel",
                    id: panel.id,
                    panel,
                    index: i,
                });
                const nextPanel = panels[i + 1];
                if (nextPanel) {
                    items.push({
                        type: "handle",
                        id: `${panel.id}:${nextPanel.id}`,
                        beforeId: panel.id,
                        afterId: nextPanel.id,
                        index: i,
                    });
                }
            }
            return items;
        },

        getPanels() {
            return panels;
        },

        getPanelById(id) {
            return panels.find((panel) => panel.id === id);
        },

        getLayout() {
            return panels.map((panel) => panel.id).join(":");
        },

        startDrag(id, nextRoom) {
            service.send({ type: "POINTER.DOWN", id, room: nextRoom });
        },

        moveDrag(deltaPercent, nextRoom) {
            service.send({
                type: "POINTER.MOVE",
                deltaPercent,
                room: nextRoom,
            });
        },

        endDrag() {
            service.send({ type: "POINTER.UP" });
        },

        resizeBy(id, deltaPercent, nextRoom) {
            service.send({
                type: "KEYBOARD.MOVE",
                id,
                deltaPercent,
                room: nextRoom,
            });
        },

        hoverTrigger(id, temp) {
            service.send({ type: "POINTER.OVER", id, temp });
        },

        unhoverTrigger(id) {
            service.send({ type: "POINTER.LEAVE", id });
        },

        focusTrigger(id) {
            service.send({ type: "FOCUS", id });
        },

        blurTrigger() {
            service.send({ type: "BLUR" });
        },
    };
}
