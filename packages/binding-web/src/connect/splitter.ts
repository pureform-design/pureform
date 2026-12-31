import { dataAttr } from "@pureform/fsm-web";
import * as splitter from "@pureform/machines/splitter";

import { splitterRoom } from "../splitter-release";
import type { WebNormalizeProps } from "./button";

const identityNormalize: WebNormalizeProps = (props) => props;

interface SplitterTriggerRegConfig {
    registry: splitter.SplitterRegistry | undefined;
    orientation: "horizontal" | "vertical";
    dir: "ltr" | "rtl";
    rootId: string;
    disabled: boolean;
}

interface SplitterTriggerRefEntry {
    el: HTMLElement | null;
    config: SplitterTriggerRegConfig;
    onUpdate: (el: HTMLElement | null) => void;
    ref: (el: HTMLElement | null) => void;
}

const splitterDragCleanups = new WeakMap<object, () => void>();
const splitterRegistryCleanups = new WeakMap<object, Map<string, () => void>>();
const splitterTriggerRefs = new WeakMap<
    object,
    Map<string, SplitterTriggerRefEntry>
>();

function splitterServiceKey(owner: object): object {
    return (owner as { readonly refs?: object }).refs ?? owner;
}

function injectDragCursorStyle(
    doc: Document | null | undefined,
    cursor: string,
    nonce?: string,
): () => void {
    if (typeof document === "undefined" || !doc || !doc.head) {
        return () => {};
    }
    const style = doc.createElement("style");
    style.setAttribute("data-pureform-splitter-cursor", "true");
    if (nonce) {
        style.setAttribute("nonce", nonce);
    }
    style.textContent = `* { cursor: ${cursor} !important; user-select: none !important; -webkit-user-select: none !important; }`;
    doc.head.appendChild(style);
    let removed = false;
    return () => {
        if (removed) return;
        removed = true;
        style.remove();
    };
}

/** Removes any active window pointer listeners, drag cursor stylesheets, and registry entries registered by `connectSplitterWeb`. */
export function endSplitterInteractions(owner: object): void {
    const key = splitterServiceKey(owner);
    const cleanup = splitterDragCleanups.get(key);
    if (cleanup) {
        splitterDragCleanups.delete(key);
        cleanup();
    }
    const regMap = splitterRegistryCleanups.get(key);
    if (regMap) {
        for (const unreg of regMap.values()) {
            unreg();
        }
        regMap.clear();
        splitterRegistryCleanups.delete(key);
    }
    const refMap = splitterTriggerRefs.get(key);
    if (refMap) {
        refMap.clear();
        splitterTriggerRefs.delete(key);
    }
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
    getLabelProps(props: { readonly id: string }): Record<string, unknown>;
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
    const panels = api.getPanels();
    const keyboardResizeBy = service.prop("keyboardResizeBy");
    const nonce = service.prop("nonce");
    const registry = service.prop("registry");

    const key = splitterServiceKey(service);
    service.refs.set("onDispose", () => {
        endSplitterInteractions(service);
    });

    const rootId = ids?.root ?? `splitter:${id}`;
    const panelId = (panel: string) =>
        ids?.panel?.(panel) ?? `splitter:${id}:panel:${panel}`;
    const triggerId = (trigger: string) =>
        ids?.resizeTrigger?.(trigger) ?? `splitter:${id}:splitter:${trigger}`;
    const labelId = (trigger: string) =>
        ids?.label?.(trigger) ?? `splitter:${id}:label:${trigger}`;

    const along = (event: { clientX: number; clientY: number }): number =>
        horizontal ? (rtl ? -event.clientX : event.clientX) : event.clientY;

    const alongPoint = (point: splitter.SplitterPoint): number =>
        horizontal ? (rtl ? -point.x : point.x) : point.y;

    const findRoot = (element: Element | null): HTMLElement | null => {
        if (typeof document === "undefined") return null;
        const doc = element?.ownerDocument ?? document;
        return (
            (doc.getElementById(rootId) as HTMLElement | null) ??
            (element?.closest("[data-part='root']") as HTMLElement | null)
        );
    };

    const registerTriggerElement = (
        triggerKey: string,
        el: HTMLElement | null,
        disabled: boolean,
    ) => {
        let regMap = splitterRegistryCleanups.get(key);
        const existing = regMap?.get(triggerKey);
        if (existing) {
            existing();
            regMap?.delete(triggerKey);
        }
        if (!el || !registry || disabled) return;
        if (!regMap) {
            regMap = new Map();
            splitterRegistryCleanups.set(key, regMap);
        }
        let dragStartPos = 0;
        let dragRoom = 0;
        const unreg = registry.register({
            id: `${rootId}:${triggerKey}`,
            orientation,
            getRect: () => {
                const r = el.getBoundingClientRect();
                return {
                    x: r.left,
                    y: r.top,
                    width: r.width,
                    height: r.height,
                };
            },
            onDragStart: (point) => {
                const root = findRoot(el);
                dragRoom = splitterRoom(root, horizontal);
                dragStartPos = alongPoint(point);
                api.startDrag(triggerKey, dragRoom);
            },
            onDragMove: (point) => {
                const root = findRoot(el);
                const currentRoom = splitterRoom(root, horizontal) || dragRoom;
                if (currentRoom <= 0) return;
                const deltaPx = alongPoint(point) - dragStartPos;
                api.moveDrag((deltaPx / currentRoom) * 100, currentRoom);
            },
            onDragEnd: () => {
                api.endDrag();
            },
        });
        regMap.set(triggerKey, unreg);
    };

    const getTriggerRef = (
        triggerKey: string,
        disabled: boolean,
    ): ((el: HTMLElement | null) => void) => {
        let refMap = splitterTriggerRefs.get(key);
        if (!refMap) {
            refMap = new Map();
            splitterTriggerRefs.set(key, refMap);
        }
        const nextConfig: SplitterTriggerRegConfig = {
            registry,
            orientation,
            dir,
            rootId,
            disabled,
        };
        let entry = refMap.get(triggerKey);
        if (!entry) {
            const created: SplitterTriggerRefEntry = {
                el: null,
                config: nextConfig,
                onUpdate: (el) =>
                    registerTriggerElement(triggerKey, el, disabled),
                ref(el: HTMLElement | null) {
                    if (created.el === el) return;
                    created.el = el;
                    created.onUpdate(el);
                },
            };
            entry = created;
            refMap.set(triggerKey, entry);
        } else {
            const prev = entry.config;
            const changed =
                prev.registry !== nextConfig.registry ||
                prev.orientation !== nextConfig.orientation ||
                prev.dir !== nextConfig.dir ||
                prev.rootId !== nextConfig.rootId ||
                prev.disabled !== nextConfig.disabled;
            entry.config = nextConfig;
            entry.onUpdate = (el) =>
                registerTriggerElement(triggerKey, el, disabled);
            if (changed && entry.el !== null) {
                entry.onUpdate(entry.el);
            }
        }
        return entry.ref;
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
            const collapsed = api.isPanelCollapsed(props.id);
            return normalize({
                id: panelId(props.id),
                dir,
                ...splitter.parts.panel.attrs,
                "data-id": props.id,
                "data-ownedby": rootId,
                "data-orientation": orientation,
                "data-collapsed": dataAttr(collapsed),
                style: {
                    flexBasis: 0,
                    flexGrow: size,
                    flexShrink: 1,
                    overflow: "hidden",
                },
            });
        },

        getLabelProps(props: { readonly id: string }) {
            return normalize({
                id: labelId(props.id),
                dir,
                "data-orientation": orientation,
            });
        },

        getResizeTriggerProps(props: splitter.ResizeTriggerProps) {
            const state = api.getResizeTriggerState(props);
            const [beforeId = "", afterId = ""] = props.id.split(":");
            const index = panels.findIndex((panel) => panel.id === beforeId);
            const now = index >= 0 ? (api.size[index] ?? 0) : 0;
            const bounds =
                index >= 0 ? api.getPanelBounds(index) : { min: 0, max: 100 };
            const dataState = state.dragging
                ? "dragging"
                : state.focused
                  ? "focus"
                  : state.hovered
                    ? "hover"
                    : state.hoverTemp
                      ? "hover:temp"
                      : "idle";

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
                "data-hover": dataAttr(state.hovered || state.hoverTemp),
                "data-state": dataState,
                "aria-orientation": horizontal ? "vertical" : "horizontal",
                "aria-valuenow": Math.round(now),
                "aria-valuemin": Math.round(bounds.min),
                "aria-valuemax": Math.round(bounds.max),
                "aria-labelledby": ids?.label ? labelId(props.id) : undefined,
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
                ref:
                    registry || splitterTriggerRefs.get(key)?.has(props.id)
                        ? getTriggerRef(props.id, state.disabled)
                        : undefined,
                onPointerEnter() {
                    if (state.disabled) return;
                    api.hoverTrigger(props.id);
                },
                onPointerLeave() {
                    api.unhoverTrigger(props.id);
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
                    if (typeof document === "undefined") return;
                    const prevCleanup = splitterDragCleanups.get(key);
                    if (prevCleanup) {
                        splitterDragCleanups.delete(key);
                        prevCleanup();
                    }
                    const target = event.currentTarget as HTMLElement | null;
                    const doc = target?.ownerDocument ?? document;
                    const win = doc.defaultView ?? window;
                    const point = { x: event.clientX, y: event.clientY };

                    const useIntersection =
                        registry !== undefined &&
                        registry.isIntersection(point, event.pointerType);

                    const cursor = useIntersection
                        ? "move"
                        : horizontal
                          ? "col-resize"
                          : "row-resize";
                    const removeCursorStyle = injectDragCursorStyle(
                        doc,
                        cursor,
                        nonce,
                    );

                    target?.focus({ preventScroll: true });

                    if (useIntersection && registry) {
                        registry.startDrag(point, event.pointerType);

                        const onMove = (moveEvent: PointerEvent) => {
                            registry.moveDrag({
                                x: moveEvent.clientX,
                                y: moveEvent.clientY,
                            });
                        };
                        let ended = false;
                        const detach = () => {
                            win.removeEventListener(
                                "pointermove",
                                onMove,
                                true,
                            );
                            win.removeEventListener("pointerup", onUp, true);
                            win.removeEventListener(
                                "pointercancel",
                                onUp,
                                true,
                            );
                            removeCursorStyle();
                            if (splitterDragCleanups.get(key) === detach) {
                                splitterDragCleanups.delete(key);
                            }
                            if (!ended) {
                                ended = true;
                                registry.endDrag();
                            }
                        };
                        const onUp = () => {
                            detach();
                        };
                        splitterDragCleanups.set(key, detach);
                        win.addEventListener("pointermove", onMove, true);
                        win.addEventListener("pointerup", onUp, true);
                        win.addEventListener("pointercancel", onUp, true);
                        return;
                    }

                    const root = findRoot(target);
                    const room = splitterRoom(root, horizontal);
                    const startPos = along(event);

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
                    const detach = () => {
                        win.removeEventListener("pointermove", onMove, true);
                        win.removeEventListener("pointerup", onUp, true);
                        win.removeEventListener("pointercancel", onUp, true);
                        removeCursorStyle();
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
                    if (event.key === "Enter") {
                        const beforePanel = panels.find(
                            (panel) => panel.id === beforeId,
                        );
                        const afterPanel = panels.find(
                            (panel) => panel.id === afterId,
                        );
                        const targetPanel = beforePanel?.collapsible
                            ? beforePanel
                            : afterPanel?.collapsible
                              ? afterPanel
                              : undefined;
                        if (targetPanel) {
                            event.preventDefault();
                            const target =
                                event.currentTarget as HTMLElement | null;
                            const room = splitterRoom(
                                findRoot(target),
                                horizontal,
                            );
                            if (room > 0) {
                                api.setRoom(room);
                            }
                            const freshApi = splitter.createApi(service);
                            if (freshApi.isPanelCollapsed(targetPanel.id)) {
                                freshApi.expandPanel(targetPanel.id);
                            } else {
                                freshApi.collapsePanel(targetPanel.id);
                            }
                        }
                        return;
                    }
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
                "data-hover": dataAttr(state.hovered || state.hoverTemp),
            });
        },
    };
}
