import { splitterLimits } from "@pureform/binding-core";

import type {
    ResizeTriggerProps,
    SplitterApi,
    SplitterService,
} from "./splitter.types";

export function createApi(service: SplitterService): SplitterApi {
    const size = service.context.get("size");
    const dragging = service.state.matches("dragging");
    const activeResizeId = service.context.get("activeResizeId");
    const focusedId = service.context.get("focusedId");
    const room = service.context.get("room");
    const panels = service.prop("panels");
    const limits = splitterLimits(panels, room);

    return {
        size,
        dragging,
        activeResizeId,
        focusedId,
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
                disabled: Boolean(props.disabled),
            };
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

        focusTrigger(id) {
            service.send({ type: "FOCUS", id });
        },

        blurTrigger() {
            service.send({ type: "BLUR" });
        },
    };
}
