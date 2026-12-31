// Web DOM connector for the pure @pureform/machines/scroll-area state machine.

import { dataAttr } from "@pureform/fsm-web";
import * as scrollArea from "@pureform/machines/scroll-area";

import type { WebNormalizeProps } from "./button";

const identityNormalize: WebNormalizeProps = (props) => props;

export interface ScrollAreaWebApi extends scrollArea.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getViewportProps: () => Record<string, unknown>;
    readonly getContentProps: () => Record<string, unknown>;
    readonly getScrollbarProps: (
        props?: scrollArea.ScrollbarProps,
    ) => Record<string, unknown>;
    readonly getThumbProps: (
        props?: scrollArea.ScrollbarProps,
    ) => Record<string, unknown>;
    readonly getCornerProps: () => Record<string, unknown>;
}

interface ScrollAreaDomController {
    service: scrollArea.Service;
    viewportEl: HTMLElement | null;
    contentEl: HTMLElement | null;
    stopViewport: (() => void) | null;
    stopResize: (() => void) | null;
    stopDrag: (() => void) | null;
    readonly setViewportEl: (el: HTMLElement | null) => void;
    readonly setContentEl: (el: HTMLElement | null) => void;
    readonly syncMetrics: (isScroll?: boolean) => void;
    readonly cleanupDrag: () => void;
}

const controllers = new WeakMap<object, ScrollAreaDomController>();

function getController(service: scrollArea.Service): ScrollAreaDomController {
    const key = service.refs as object;
    let ctrl = controllers.get(key);
    if (ctrl) {
        ctrl.service = service;
        return ctrl;
    }

    const cleanupViewport = () => {
        ctrl?.stopViewport?.();
        if (ctrl) ctrl.stopViewport = null;
    };

    const cleanupResize = () => {
        ctrl?.stopResize?.();
        if (ctrl) ctrl.stopResize = null;
    };

    const cleanupDrag = () => {
        ctrl?.stopDrag?.();
        if (ctrl) ctrl.stopDrag = null;
    };

    const syncMetrics = (isScroll = false) => {
        const vp = ctrl?.viewportEl;
        if (!vp) return;
        const metrics: scrollArea.ScrollAreaMetrics = {
            scrollTop: vp.scrollTop ?? 0,
            scrollLeft: vp.scrollLeft ?? 0,
            scrollHeight: vp.scrollHeight ?? 0,
            scrollWidth: vp.scrollWidth ?? 0,
            clientHeight: vp.clientHeight ?? 0,
            clientWidth: vp.clientWidth ?? 0,
        };
        ctrl!.service.send({
            type: isScroll ? "SCROLL" : "METRICS.UPDATE",
            metrics,
        });
    };

    const reconnectResize = () => {
        cleanupResize();
        if (typeof ResizeObserver !== "function") return;
        if (!ctrl?.viewportEl && !ctrl?.contentEl) return;
        const observer = new ResizeObserver(() => {
            syncMetrics(false);
        });
        if (ctrl.viewportEl) observer.observe(ctrl.viewportEl);
        if (ctrl.contentEl) observer.observe(ctrl.contentEl);
        ctrl.stopResize = () => {
            observer.disconnect();
        };
    };

    ctrl = {
        service,
        viewportEl: null,
        contentEl: null,
        stopViewport: null,
        stopResize: null,
        stopDrag: null,
        syncMetrics,
        cleanupDrag,
        setViewportEl(el) {
            if (ctrl!.viewportEl === el) return;
            cleanupViewport();
            cleanupDrag();
            ctrl!.viewportEl = el;
            if (el) {
                const onScroll = () => syncMetrics(true);
                el.addEventListener("scroll", onScroll, { passive: true });
                ctrl!.stopViewport = () => {
                    el.removeEventListener("scroll", onScroll);
                };
                syncMetrics(false);
            }
            reconnectResize();
        },
        setContentEl(el) {
            if (ctrl!.contentEl === el) return;
            ctrl!.contentEl = el;
            if (el) syncMetrics(false);
            reconnectResize();
        },
    };
    controllers.set(key, ctrl);
    return ctrl;
}

/** Connects a running scroll-area FSM service to Web DOM attribute/event props. */
export function connectScrollAreaWeb(
    service: scrollArea.Service,
    normalize: WebNormalizeProps = identityNormalize,
): ScrollAreaWebApi {
    const api = scrollArea.createApi(service);
    const ctrl = getController(service);

    return {
        ...api,

        scrollTo(options) {
            const vp = ctrl.viewportEl;
            if (vp) {
                if (typeof vp.scrollTo === "function") {
                    const opts: ScrollToOptions = {};
                    if (options.top !== undefined) opts.top = options.top;
                    if (options.left !== undefined) opts.left = options.left;
                    if (options.behavior !== undefined) {
                        opts.behavior = options.behavior;
                    }
                    vp.scrollTo(opts);
                } else {
                    if (options.top !== undefined) vp.scrollTop = options.top;
                    if (options.left !== undefined) {
                        vp.scrollLeft = options.left;
                    }
                }
            }
            api.scrollTo(options);
        },

        scrollToEdge(details) {
            const vp = ctrl.viewportEl;
            if (vp) {
                const target: ScrollToOptions =
                    details.edge === "top"
                        ? { top: 0 }
                        : details.edge === "bottom"
                          ? {
                                top: Math.max(
                                    0,
                                    vp.scrollHeight - vp.clientHeight,
                                ),
                            }
                          : details.edge === "left"
                            ? { left: 0 }
                            : {
                                  left: Math.max(
                                      0,
                                      vp.scrollWidth - vp.clientWidth,
                                  ),
                              };
                if (details.behavior !== undefined) {
                    target.behavior = details.behavior;
                }
                if (typeof vp.scrollTo === "function") {
                    vp.scrollTo(target);
                } else {
                    if (target.top !== undefined) vp.scrollTop = target.top;
                    if (target.left !== undefined) vp.scrollLeft = target.left;
                }
            }
            api.scrollToEdge(details);
        },

        getRootProps() {
            return normalize({
                id: api.ids.root,
                dir: api.dir,
                "data-scope": "scroll-area",
                "data-part": "root",
                "data-overflow-x": dataAttr(api.hasOverflowX),
                "data-overflow-y": dataAttr(api.hasOverflowY),
                "data-scrolling": dataAttr(api.scrolling),
                "data-hover": dataAttr(api.hovering),
                onPointerEnter() {
                    service.send({ type: "POINTER_ENTER" });
                },
                onPointerLeave() {
                    service.send({ type: "POINTER_LEAVE" });
                },
            });
        },

        getViewportProps() {
            return normalize({
                id: api.ids.viewport,
                dir: api.dir,
                tabIndex: api.hasOverflowX || api.hasOverflowY ? 0 : undefined,
                "data-scope": "scroll-area",
                "data-part": "viewport",
                "data-overflow-x": dataAttr(api.hasOverflowX),
                "data-overflow-y": dataAttr(api.hasOverflowY),
                "data-at-top": dataAttr(api.isAtTop),
                "data-at-bottom": dataAttr(api.isAtBottom),
                "data-at-left": dataAttr(api.isAtLeft),
                "data-at-right": dataAttr(api.isAtRight),
                ref: ctrl.setViewportEl,
            });
        },

        getContentProps() {
            return normalize({
                id: api.ids.content,
                dir: api.dir,
                "data-scope": "scroll-area",
                "data-part": "content",
                ref: ctrl.setContentEl,
            });
        },

        getScrollbarProps(props?: scrollArea.ScrollbarProps) {
            const orientation = props?.orientation ?? "vertical";
            const state = api.getScrollbarState({ orientation });
            const hasOverflow =
                orientation === "vertical"
                    ? api.hasOverflowY
                    : api.hasOverflowX;
            return normalize({
                id: api.ids.scrollbar(orientation),
                dir: api.dir,
                hidden: !hasOverflow,
                "data-scope": "scroll-area",
                "data-part": "scrollbar",
                "data-orientation": orientation,
                "data-state": state.visible ? "visible" : "hidden",
                "data-hover": dataAttr(state.hovering),
                "data-scrolling": dataAttr(state.scrolling),
                "data-dragging": dataAttr(state.dragging),
            });
        },

        getThumbProps(props?: scrollArea.ScrollbarProps) {
            const orientation = props?.orientation ?? "vertical";
            const state = api.getScrollbarState({ orientation });
            const style =
                orientation === "vertical"
                    ? {
                          height: `${api.thumbHeightPercent}%`,
                          top: `${api.thumbOffsetYPercent}%`,
                      }
                    : {
                          width: `${api.thumbWidthPercent}%`,
                          left: `${api.thumbOffsetXPercent}%`,
                      };
            return normalize({
                id: api.ids.thumb(orientation),
                dir: api.dir,
                "data-scope": "scroll-area",
                "data-part": "thumb",
                "data-orientation": orientation,
                "data-state": state.visible ? "visible" : "hidden",
                "data-dragging": dataAttr(state.dragging),
                style,
                onPointerDown(event: PointerEvent) {
                    if (event.button !== 0) return;
                    event.preventDefault();
                    ctrl.cleanupDrag();
                    const thumbEl = event.currentTarget as HTMLElement | null;
                    const trackEl = thumbEl?.parentElement ?? null;
                    const doc =
                        thumbEl?.ownerDocument ??
                        (typeof document !== "undefined" ? document : null);
                    service.send({
                        type: "THUMB.POINTER_DOWN",
                        orientation,
                    });
                    if (!doc) return;
                    let lastPos =
                        orientation === "vertical"
                            ? event.clientY
                            : event.clientX;
                    const onPointerMove = (moveEvent: PointerEvent) => {
                        const pos =
                            orientation === "vertical"
                                ? moveEvent.clientY
                                : moveEvent.clientX;
                        const deltaPx = pos - lastPos;
                        lastPos = pos;
                        if (deltaPx === 0) return;
                        const trackRect = trackEl?.getBoundingClientRect?.();
                        const thumbRect = thumbEl?.getBoundingClientRect?.();
                        const trackSize =
                            orientation === "vertical"
                                ? (trackRect?.height ?? 0) -
                                  (thumbRect?.height ?? 0)
                                : (trackRect?.width ?? 0) -
                                  (thumbRect?.width ?? 0);
                        const denom = trackSize > 0 ? trackSize : 100;
                        const deltaRatio = deltaPx / denom;
                        service.send({
                            type: "THUMB.POINTER_MOVE",
                            orientation,
                            deltaRatio,
                        });
                        const vp = ctrl.viewportEl;
                        if (vp) {
                            const updated = service.context.get("metrics");
                            if (orientation === "vertical") {
                                vp.scrollTop = updated.scrollTop;
                            } else {
                                vp.scrollLeft = updated.scrollLeft;
                            }
                        }
                    };
                    const onPointerUp = () => {
                        ctrl.cleanupDrag();
                        service.send({ type: "THUMB.POINTER_UP" });
                    };
                    doc.addEventListener("pointermove", onPointerMove, true);
                    doc.addEventListener("pointerup", onPointerUp, true);
                    doc.addEventListener("pointercancel", onPointerUp, true);
                    ctrl.stopDrag = () => {
                        doc.removeEventListener(
                            "pointermove",
                            onPointerMove,
                            true,
                        );
                        doc.removeEventListener("pointerup", onPointerUp, true);
                        doc.removeEventListener(
                            "pointercancel",
                            onPointerUp,
                            true,
                        );
                    };
                },
            });
        },

        getCornerProps() {
            const visible = api.hasOverflowX && api.hasOverflowY;
            return normalize({
                id: api.ids.corner,
                dir: api.dir,
                hidden: !visible,
                "data-scope": "scroll-area",
                "data-part": "corner",
            });
        },
    };
}
