import { dataAttr } from "@pureform/fsm-web";
import * as splitter from "@pureform/machines/splitter";

import { splitterRoom } from "../splitter-release";
import type { WebNormalizeProps } from "./button";

const identityNormalize: WebNormalizeProps = (props) => props;

const splitterDragCleanups = new WeakMap<object, () => void>();

function splitterServiceKey(owner: object): object {
    return (owner as { readonly refs?: object }).refs ?? owner;
}

/** Removes any active window pointer listeners registered by `connectSplitterWeb`. */
export function endSplitterInteractions(owner: object): void {
    const key = splitterServiceKey(owner);
    const cleanup = splitterDragCleanups.get(key);
    if (!cleanup) return;
    splitterDragCleanups.delete(key);
    cleanup();
}

export interface SplitterWebApi extends splitter.Api {
    getRootProps(): Record<string, unknown>;
    getPanelProps(props: { readonly id: string }): Record<string, unknown>;
    getResizeTriggerProps(
        props: splitter.ResizeTriggerProps,
    ): Record<string, unknown>;
    getResizeTriggerIndicator(
        props: splitter.ResizeTriggerProps,
    ): Record<string, unknown>;
}

/** Connects a running splitter FSM service to Web DOM attribute/event props. */
export function connectSplitterWeb(
    service: splitter.Service,
    normalize: WebNormalizeProps = identityNormalize,
): SplitterWebApi {
    const api = splitter.createApi(service);
    const id = service.prop("id");
    const ids = service.prop("ids");
    const dir = service.prop("dir");
    const orientation = service.prop("orientation");
    const horizontal = service.computed("isHorizontal");
    const rtl = service.computed("isRtl");
    const panels = service.prop("panels");
    const keyboardResizeBy = service.prop("keyboardResizeBy");

    const rootId = ids?.root ?? `splitter:${id}`;
    const panelId = (panel: string) =>
        ids?.panel?.(panel) ?? `splitter:${id}:panel:${panel}`;
    const triggerId = (trigger: string) =>
        ids?.resizeTrigger?.(trigger) ?? `splitter:${id}:splitter:${trigger}`;

    const along = (event: { clientX: number; clientY: number }): number =>
        horizontal ? (rtl ? -event.clientX : event.clientX) : event.clientY;

    const findRoot = (element: Element | null): HTMLElement | null => {
        const doc = element?.ownerDocument ?? document;
        return (
            (doc.getElementById(rootId) as HTMLElement | null) ??
            (element?.closest("[data-part='root']") as HTMLElement | null)
        );
    };

    return {
        ...api,

        getRootProps() {
            return normalize({
                id: rootId,
                dir,
                ...splitter.parts.root.attrs,
                "data-orientation": orientation,
                style: {
                    display: "flex",
                    flexDirection: horizontal ? "row" : "column",
                    height: "100%",
                    width: "100%",
                    overflow: "hidden",
                },
            });
        },

        getPanelProps(props: { readonly id: string }) {
            const size = api.getPanelSize(props.id);
            return normalize({
                id: panelId(props.id),
                dir,
                ...splitter.parts.panel.attrs,
                "data-ownedby": rootId,
                "data-orientation": orientation,
                style: {
                    flexBasis: 0,
                    flexGrow: size,
                    flexShrink: 1,
                    overflow: "hidden",
                },
            });
        },

        getResizeTriggerProps(props: splitter.ResizeTriggerProps) {
            const state = api.getResizeTriggerState(props);
            const [beforeId = "", afterId = ""] = props.id.split(":");
            const index = panels.findIndex((panel) => panel.id === beforeId);
            const now = index >= 0 ? (api.size[index] ?? 0) : 0;
            const bounds =
                index >= 0 ? api.getPanelBounds(index) : { min: 0, max: 100 };

            return normalize({
                id: triggerId(props.id),
                dir,
                role: "separator",
                tabIndex: state.disabled ? undefined : 0,
                ...splitter.parts.resizeTrigger.attrs,
                "data-ownedby": rootId,
                "data-orientation": orientation,
                "data-disabled": dataAttr(state.disabled),
                "data-focus": dataAttr(state.focused),
                "data-state": state.dragging ? "dragging" : "idle",
                "aria-orientation": horizontal ? "vertical" : "horizontal",
                "aria-valuenow": Math.round(now),
                "aria-valuemin": Math.round(bounds.min),
                "aria-valuemax": Math.round(bounds.max),
                "aria-controls":
                    beforeId && afterId
                        ? `${panelId(beforeId)} ${panelId(afterId)}`
                        : undefined,
                style: {
                    touchAction: "none",
                    userSelect: "none",
                    WebkitUserSelect: "none",
                    cursor: state.disabled
                        ? undefined
                        : horizontal
                          ? "col-resize"
                          : "row-resize",
                },
                onFocus() {
                    if (state.disabled) return;
                    api.focusTrigger(props.id);
                },
                onBlur() {
                    api.blurTrigger();
                },
                onPointerDown(event: PointerEvent) {
                    if (state.disabled || event.button !== 0) return;
                    endSplitterInteractions(service);
                    const target = event.currentTarget as HTMLElement | null;
                    const doc = target?.ownerDocument ?? document;
                    const win = doc.defaultView ?? window;
                    const root = findRoot(target);
                    const room = splitterRoom(root, horizontal);
                    const startPos = along(event);

                    target?.focus({ preventScroll: true });
                    api.startDrag(props.id, room);

                    const onMove = (moveEvent: PointerEvent) => {
                        const currentRoom =
                            splitterRoom(root, horizontal) || room;
                        if (currentRoom <= 0) return;
                        const deltaPx = along(moveEvent) - startPos;
                        api.moveDrag(
                            (deltaPx / currentRoom) * 100,
                            currentRoom,
                        );
                    };
                    const key = splitterServiceKey(service);
                    const detach = () => {
                        win.removeEventListener("pointermove", onMove, true);
                        win.removeEventListener("pointerup", onUp, true);
                        win.removeEventListener("pointercancel", onUp, true);
                        if (splitterDragCleanups.get(key) === detach) {
                            splitterDragCleanups.delete(key);
                        }
                    };
                    const onUp = () => {
                        detach();
                        api.endDrag();
                    };
                    splitterDragCleanups.set(key, detach);
                    win.addEventListener("pointermove", onMove, true);
                    win.addEventListener("pointerup", onUp, true);
                    win.addEventListener("pointercancel", onUp, true);
                },
                onKeyDown(event: KeyboardEvent) {
                    if (state.disabled) return;
                    const target = event.currentTarget as HTMLElement | null;
                    const root = findRoot(target);
                    const room = splitterRoom(root, horizontal);
                    const step = event.shiftKey ? 10 : keyboardResizeBy;
                    const forward = horizontal
                        ? rtl
                            ? "ArrowLeft"
                            : "ArrowRight"
                        : "ArrowDown";
                    const backward = horizontal
                        ? rtl
                            ? "ArrowRight"
                            : "ArrowLeft"
                        : "ArrowUp";

                    if (event.key === forward) {
                        event.preventDefault();
                        api.resizeBy(props.id, step, room);
                    } else if (event.key === backward) {
                        event.preventDefault();
                        api.resizeBy(props.id, -step, room);
                    } else if (event.key === "Home") {
                        event.preventDefault();
                        api.resizeBy(props.id, -100, room);
                    } else if (event.key === "End") {
                        event.preventDefault();
                        api.resizeBy(props.id, 100, room);
                    }
                },
            });
        },

        getResizeTriggerIndicator(props: splitter.ResizeTriggerProps) {
            const state = api.getResizeTriggerState(props);
            return normalize({
                dir,
                ...splitter.parts.resizeTriggerIndicator.attrs,
                "data-orientation": orientation,
                "data-disabled": dataAttr(state.disabled),
                "data-focus": dataAttr(state.focused),
            });
        },
    };
}
